// Test the full HTTP path on temporary ports, including a simulated Ollama endpoint.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{spawn}=require('node:child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'leadtest-'));
 const server=http.createServer(async(req,res)=>{
 if(req.url==='/api/tags')return res.end(JSON.stringify({models:[{name:'llama3.2:1b'}]}));
 let text='';for await(const chunk of req)text+=chunk;
 const p=JSON.parse(text);assert.equal(p.model,'llama3.2:1b');
 const q={'Cedar Pantry':'How do you prioritize outlet visits?','Hillcrest Foods':'How do you sync retailer orders?','Orchard Soap':'Can you provide our inventory levels??'}[JSON.parse(p.prompt).company];
 res.end(JSON.stringify({response:JSON.stringify({question:q}),done_reason:'stop'}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const child=spawn(process.execPath,['server.js'],{env:{...process.env,LEADDESK_HOME:dir,LEADDESK_PORT:'4319',LEADDESK_TEST_PORT:String(server.address().port),NODE_ENV:'test'}});
 try{
 await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',()=>reject(Error('Start failed')))});
 const base='http://127.0.0.1:4319/';
 const get=async u=>(await fetch(base+u)).json();
 const post=async(u,data)=>{const res=await fetch(base+u,{method:'POST',headers:{'X-LeadDesk':'local'},body:JSON.stringify(data)});const obj=await res.json();assert(res.ok,obj.error);return obj};
 assert.equal((await get('health')).state,'Ollama ready');
 const file=fs.readFileSync('Prospects.csv','utf8');await post('import',{csv:file});
 const node=require('./LeadDesk_n8n.json').nodes[1].parameters;
 const kick=await fetch(node.url.replace('4317','4319'),{method:node.method,headers:Object.fromEntries(node.headerParameters.parameters.map(x=>[x.name,x.value]))});
 assert.equal((await kick.json()).total,3);
 for(let i=0;i<100&&(await get('state')).job.running;i++)await sleep(30);
 const {rows}=await get('state');assert.deepEqual(rows.slice(0,3).map(x=>x.origin),['Ollama','Ollama','Template']);
 await post('save',{id:1,subject:'Approved draft',body:'Check persistence',approve:true});
 const approved=async()=>await (await fetch(base+'approved.csv')).text();
 assert((await approved()).includes('Approved draft'));
 await post('add',{...rows[0],opt_out:'yes'});
 assert(!(await approved()).includes('Approved draft'));
 assert.equal((await get('state')).rows[0].status,'Suppressed');
 console.log('Passed • CSV to SQLite, n8n HTTP trigger, simulated local model, quality fallback, approval and retroactive suppression');
 }finally{child.kill();server.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
