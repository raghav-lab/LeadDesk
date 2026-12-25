const ollamaPort=process.env.NODE_ENV==='test'?Number(process.env.LEADDESK_TEST_PORT||11434):11434;
const {DatabaseSync}=require('node:sqlite'),http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {parseCSV,clean,classify,draft,csv,model}=require('./engine');
const port=Number(process.env.LEADDESK_PORT||4317),base='http://127.0.0.1:'+port;
const dir=process.env.LEADDESK_HOME||path.join(os.homedir(),'.leaddesk-local');
fs.mkdirSync(dir,{recursive:true,mode:0o700});
const db=new DatabaseSync(path.join(dir,'leads.sqlite'));
db.exec('CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
const list=()=>db.prepare('SELECT * FROM leads ORDER BY id').all().map(x=>({...JSON.parse(x.data),id:x.id}));
const save=r=>db.prepare('UPDATE leads SET data=? WHERE id=?').run(JSON.stringify(r),r.id);
function add(batch){
 const rows=list();
 if(rows.length+batch.length>5000)throw Error('Workspace limit of 5,000 records reached.');
 const all=classify([...rows.map(r=>({...r})),...batch]);
 db.exec('BEGIN IMMEDIATE');
 try{
  all.forEach((r,i)=>{
   if(i>=rows.length)db.prepare('INSERT INTO leads(data) VALUES (?)').run(JSON.stringify(r));
   else if(r.status==='Suppressed'&&rows[i].status!=='Suppressed')save({...r,body:'',subject:'',origin:''});
  });db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}
}
let job={running:false,done:0,total:0,error:''};
async function generate(data){
 if(job.running)throw Error('A batch is already running.');
 const todo=list().filter(r=>data.id?r.id===data.id&&['Review','Ready'].includes(r.status):r.status==='Ready');
 if(!todo.length)throw Error('No eligible records. Add prospects or open a draft to regenerate.');
 job={running:true,done:0,total:todo.length,error:''};
 try{
  for(const r of todo){
   if(job.stop)break;
   save({...r,...await draft(r)});job.done++;
  }
 }catch(e){job.error=e.message}finally{job.running=false}
}
async function health(){
 try{const res=await fetch('http://127.0.0.1:'+ollamaPort+'/api/tags',{signal:AbortSignal.timeout(2000)});
 return (await res.json()).models.some(m=>m.name===model)?'Ollama ready':'Model missing'}
 catch{return 'Ollama offline'}
}
const routes={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css'],'/Prospects.csv':['Prospects.csv','text/csv']};
const server=http.createServer(async(req,res)=>{
 const send=(obj,type='application/json',code=200)=>{
 res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});
 res.end(type==='application/json'?JSON.stringify(obj):obj)};
 try{
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)throw Error('Local requests only.');
 const u=req.url;
 if(req.method==='GET'){
  if(Object.hasOwn(routes,u)){const [f,t]=routes[u];return send(fs.readFileSync(path.join(__dirname,f)),t)}
  if(u==='/state')return send({rows:list(),job});
  if(u==='/health')return send({model,state:await health()});
  if(u==='/export.csv'||u==='/approved.csv'){
   res.setHeader('Content-Disposition','attachment; filename="LeadDesk-'+u.slice(1)+'"');
   return send(csv(list().filter(r=>u==='/export.csv'||r.status==='Approved')),'text/csv');
  }
  return send({error:'Missing page'},'application/json',404)
 }
 if(req.method!=='POST'||req.headers['x-leaddesk']!=='local')throw Error('Invalid request.');
 let body='';req.setEncoding('utf8');for await(const c of req){body+=c;if(body.length>1800000)throw Error('File too large')}
 const data=JSON.parse(body||'{}');
 if(u==='/stop'){job.stop=true;return send({ok:true})}
 if(job.running)throw Error('Wait for this batch to finish.');
 if(u==='/run'){
  if(!list().some(r=>data.id?r.id===data.id&&['Ready','Review'].includes(r.status):r.status==='Ready'))throw Error('No prospects ready for generation.');
  void generate(data);return send({started:true,total:job.total})
 }
 if(u==='/sample')add(parseCSV(fs.readFileSync(path.join(__dirname,'Prospects.csv'),'utf8')));
 else if(u==='/import')add(parseCSV(data.csv));
 else if(u==='/add')add([clean(data)]);
 else if(u==='/save'){
  const r=list().find(x=>x.id===data.id);
  if(!r||!['Review','Approved'].includes(r.status))throw Error('Draft not editable.');
  const subject=String(data.subject).trim(),body=String(data.body).trim();
  if(!subject||!body||/[\r\n]/.test(subject)||subject.length>160||body.length>4000)throw Error('Check subject and body length.');
  save({...r,subject,body,status:data.approve?'Approved':'Review',reason:data.approve?'Approved locally. No email sent.':'Saved for review'});
 }else throw Error('Unknown action.');
 send({ok:true});
 }catch(e){send({error:e.message},'application/json',400)}
});
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port in use. If LeadDesk is already running visit '+base:e.message);process.exitCode=1});
server.listen(port,'127.0.0.1',()=>{
 console.log('LeadDesk running at '+base+' • Ctrl+C to stop');
 if(process.argv.includes('--open')&&process.platform==='darwin')require('node:child_process').spawn('open',[base]);
});
