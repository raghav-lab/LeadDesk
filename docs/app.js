const columns=['company','sector','role','signal','source','opt_out'];
function parseCSV(s){
 const lines=[];let row=[],q=false,field='';
 s=s.replace(/^\uFEFF/,'')+'\n';
 for(let i=0;i<s.length;i++){
  let c=s[i];
  if(c==='"'){
   if(q&&s[i+1]==='"'){field+='"';i++}
   else q=!q;
  }else if(!q&&[',','\n','\r'].includes(c)){
   row.push(field.trim());field='';
   if(c!==','){if(row.some(Boolean))lines.push(row);row=[]}
  }else field+=c;
 }
 if(q)throw Error('Unclosed quote in CSV.');
 const keys=(lines.shift()||[]).map(x=>x.toLowerCase());
 if(columns.some(k=>!keys.includes(k))||new Set(keys).size!==keys.length)throw Error('Use the six headers in Prospects.csv.');
 if(!lines.length||lines.length>500)throw Error('Import between 1 and 500 rows.');
 return lines.map((line,i)=>{
  if(line.length!==keys.length)throw Error('Check columns on row '+(i+2));
  return clean(Object.fromEntries(keys.map((k,j)=>[k,line[j]])));
 });
}
const tidy=s=>String(s??'').replace(/\s+/g,' ').trim();
function clean(r){
 const obj=Object.fromEntries(columns.map(k=>[k,tidy(r[k])]));
 if(!obj.company||Object.values(obj).some(v=>v.length>500)||obj.company.length>100)throw Error('Each row needs a company (max 100 characters) and fields under 501 characters.');
 obj.opt_out=obj.opt_out.toLowerCase();
 return obj;
}
function csv(rows){
 const keys=[...columns,'score','area','status','reason','origin','subject','body'];
 const escape=v=>{let s=String(v??'');if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 return '\uFEFF'+[keys,...rows.map(r=>keys.map(k=>r[k]))].map(a=>a.map(escape).join(',')).join('\r\n');
}
const angles={
 'Retailer ordering':['Retailer orders','How do you keep retailer orders in sync with your existing systems across regions?','I can show you how a retailer ordering app handles repeat orders between sales visits.',/\b(order\w*|integrat\w*|adoption|sync\w*)\b/i],
 'Distributor inventory':['Stock visibility','How do you spot stock gaps across distributors before a retailer runs out?','I can show you how a distributor dashboard flags stock gaps for replenishment.',/\b(stock\w*|inventory|replenish\w*)\b/i],
 'Field sales':['Planning outlet visits','How do your reps decide which outlets to visit first each morning?','I can show you how AI can suggest which outlets a rep should visit first and why.',/\b(outlets?|visits?|routes?|territor\w*|reps?)\b/i]
};
function classify(rows){
 const norm=s=>tidy(s).toLowerCase();
 const blocked=new Set(rows.filter(r=>/^(yes|true|1|y)$/i.test(r.opt_out)).map(r=>norm(r.company)));
 const seen=new Set();
 for(const r of rows){
  const company=norm(r.company),key=JSON.stringify([company,norm(r.role)]);
  const fit=/^(cpg|fmcg|consumer goods|consumer packaged goods)$/i.test(r.sector);
  const buyer=/\b(sales|commercial|it|transformation|distribution)\b/i.test(r.role);
  r.area=/distribut|stock|inventory/i.test(r.signal)?'Distributor inventory':/retailer|reorder|ordering/i.test(r.signal)?'Retailer ordering':/field|outlet|territor/i.test(r.signal)?'Field sales':'';
  r.score=40*fit+25*buyer+35*!!r.area;
  const url=URL.canParse(r.source)&&/^https?:\/\//i.test(r.source);
  const [status,reason]=blocked.has(company)?['Suppressed','Company opted out']:
    !/^(no|false|0|n)$/i.test(r.opt_out)||!url||!r.role||!r.signal||!r.sector?['Research','Verify role, sector, signal, source URL and opt-out status']:
    seen.has(key)?['Duplicate','This company and role are already in the queue']:
    !fit||!buyer||!r.area?['Low fit',[!fit&&'Sector',!buyer&&'Role',!r.area&&'Signal'].filter(Boolean).join(', ')+' outside target']:
    ['Ready','Sector, buyer and signal match'];
  if(status==='Ready')seen.add(key);
  r.status=status;r.reason=reason;
 }
 return rows;
}
const sampleCSV="\"company\",\"sector\",\"role\",\"signal\",\"source\",\"opt_out\"\n\"Cedar Pantry\",\"CPG\",\"Sales Director\",\"Cedar Pantry is adding field reps in Jaipur\",\"https://example.org/sample/1\",\"no\"\n\"Hillcrest Foods\",\"FMCG\",\"IT Head\",\"Hillcrest Foods is rolling out retailer ordering in two regions\",\"https://example.org/sample/2\",\"no\"\n\"Orchard Soap\",\"CPG\",\"Distribution Lead\",\"Orchard Soap is adding distributors in Pune\",\"https://example.org/sample/3\",\"no\"\n\"Cedar Pantry\",\"CPG\",\"Sales Director\",\"Cedar Pantry is adding field reps in Jaipur\",\"https://example.org/sample/4\",\"no\"\n\"Amber Drink Co\",\"FMCG\",\"Sales Head\",\"Amber Drink Co is expanding its outlet network\",\"https://example.org/sample/5\",\"yes\"\n\"Willow Labs\",\"Software\",\"Sales Head\",\"Willow Labs is expanding its field team\",\"https://example.org/sample/6\",\"no\"\n\"Cobalt Snacks\",\"CPG\",\"Commercial Director\",\"\",\"\",\"no\"\n\"Juniper Home\",\"Consumer Goods\",\"HR Manager\",\"Juniper Home is hiring field reps\",\"https://example.org/sample/8\",\"no\"";

const storeKey='LeadDesk:v3';
let memory=[];
function readRows(){try{return JSON.parse(localStorage.getItem(storeKey))||memory}catch{return memory}}
function writeRows(a){memory=a;try{localStorage.setItem(storeKey,JSON.stringify(a))}catch{say('Browser storage unavailable. Export before leaving.');}}
function addRows(batch){
 const old=readRows();
 if(old.length+batch.length>1000)throw Error('Demo limit is 1,000 records. Export and reset first.');
 const merged=classify([...old.map(x=>({...x})),...batch]);
 writeRows(merged.map((r,i)=>r.status==='Suppressed'?{...r,id:i+1,subject:'',body:'',origin:''}:old[i]||{...r,id:i+1}));
}
function template(r){
 const [topic,question,pitch]=angles[r.area];
 return {...r,subject:topic+' at '+r.company,body:['Hi '+r.company+' team,','I noticed '+r.signal.replace(/[.!?]+$/,'')+'. '+question,pitch,'Would you be open to a 15-minute demo next week?'].join('\n\n'),status:'Review',origin:'Template',reason:'Check the source and wording before approval'};
}
async function api(path,data={}){
 let a=readRows();
 if(path==='state')return {rows:a,job:{running:false}};
 if(path==='import')addRows(parseCSV(data.csv));
 if(path==='sample')addRows(parseCSV(sampleCSV));
 if(path==='add')addRows([clean(data)]);
 if(path==='run')writeRows(a.map(r=>(data.id?r.id===data.id:r.status==='Ready')?template(r):r));
 if(path==='save'){
  let r=a.find(x=>x.id===data.id);
  if(!r||!['Approved','Review'].includes(r.status))throw Error('Draft unavailable. Reload to see current records.');
  if(!data.subject.trim()||!data.body.trim())throw Error('Enter a subject and body.');
  Object.assign(r,{subject:data.subject.trim(),body:data.body.trim(),status:data.approve?'Approved':'Review',reason:data.approve?'Approved in this browser. No email sent.':'Saved for review'});
  writeRows(a);
 }
}
const el=id=>document.getElementById(id);
let rows=[],id,job={},dirty=false,last='',message='',health='Ollama ready';
function note(text){el('note').textContent=text}
function say(text){message=text;note(text)}
function safe(s){const span=document.createElement('span');span.textContent=s;return span.innerHTML}
function discard(){return !dirty||confirm('Discard unsaved edits?')}
function render(){
 const count=status=>rows.filter(r=>r.status===status).length;
 const held=rows.filter(r=>!['Approved','Review','Ready'].includes(r.status)).length;
 el('stats').innerHTML=Object.entries({'Prospects':rows.length,'Ready':count('Ready'),'For review':count('Review'),'Approved':count('Approved'),'Held back':held}).map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('');
 const show=rows.filter(r=>(!el('filter').selectedIndex||r.status===el('filter').value)&&(r.company+' '+r.role).toLowerCase().includes(el('search').value.toLowerCase()));
 if(!dirty&&!show.some(r=>r.id===id))id=show[0]?.id;
 const list=el('rows');list.replaceChildren();
 for(const r of show){
  const b=document.createElement('button');b.className='row'+(r.id===id?' active':'');
  b.innerHTML='<span>'+safe(r.company)+'<em>'+safe(r.role||'Role missing')+'</em></span><b>'+r.score+'</b><div class="pill '+(['Review','Approved','Ready'].includes(r.status)?'good':'')+'">'+safe(r.status)+'</div>';
  b.onclick=()=>{if(r.id!==id&&discard()){dirty=false;id=r.id;render()}};list.append(b);
 }
 if(!show.length)list.textContent=rows.length?'No matching prospects.':'Click Load 8 samples to try the fictional dataset, or import a CSV.';
 el('sample').hidden=!!rows.length;
 for(const k of ['sample','upload','add'])el(k).disabled=job.running;
 el('run').textContent=job.running?'Stop after current draft':'Generate drafts';
 el('run').disabled=!job.running&&!count('Ready');
 note(job.running?'Processing '+job.done+' of '+job.total+' · One draft at a time':job.error||message||(!health||health==='Ollama ready'?'':'Template mode. Open Ollama and click the status button to recheck.'));
 if(dirty)return;
 const r=rows.find(x=>x.id===id),panel=el('detail');
 if(!r){panel.innerHTML='<small>OUTREACH</small><h2>Review a draft</h2><p>Select a prospect to see why it qualified. Generate drafts for ready accounts, then edit and approve each message here.</p>';return}
 panel.innerHTML='<small>'+safe(r.area||'Account research')+' · '+r.score+'/100</small><h2>'+safe(r.company)+'</h2><p>'+safe(r.role)+' · '+safe(r.sector)+'</p><p class="hint">'+safe(r.signal||'Missing business signal')+'</p><p>'+safe(r.origin?'Question source: '+r.origin+' · ':'')+safe(r.reason)+'</p>';
 if(/^https?:\/\//i.test(r.source)&&URL.canParse(r.source)){
  const a=document.createElement('a');a.href=r.source;a.target='_blank';a.rel='noreferrer';a.textContent=new URL(r.source).hostname==='example.org'?'Fictional sample source':'Check source';panel.append(a);
 }
 if(!r.subject)return;
 panel.insertAdjacentHTML('beforeend','<label>Subject<input maxlength="160" id="subject"></label><label>Email draft<textarea maxlength="4000" id="body"></textarea></label><div class="actions"><button id="save">Save for review</button><button id="retry">Regenerate</button><button id="approve" class="primary">Approve locally</button></div>');
 for(const k of ['subject','body']){el(k).value=r[k];el(k).oninput=()=>dirty=true;el(k).disabled=job.running}
 for(const k of ['save','approve','retry'])el(k).disabled=job.running;
 el('retry').hidden=true;el('retry').onclick=()=>{if(confirm('Replace this draft with a new one?'))action('run',{id})};
 for(const k of ['save','approve'])el(k).onclick=()=>action('save',{id,subject:el('subject').value,body:el('body').value,approve:k==='approve'});
}
async function refresh(force=false){
 try{
  const data=await api('state');let next=JSON.stringify(data);
  if(!force&&last===next)return;
  if(job.running&&!data.job.running)message='Batch finished · '+data.job.done+' drafts processed. Check the question source on each draft.';
  last=next;rows=data.rows;job=data.job;render();
 }catch(e){note('Refresh this page. '+e.message)}
}
async function action(path,data={}){
 if(path!=='save'&&!discard())return;
 try{
  await api(path,data);dirty=false;
  if(['add','import','sample','run'].includes(path)){el('filter').selectedIndex=0;el('search').value=''}
  say(path==='save'?'Saved locally. No email sent.':path==='run'?'Templates applied. Review each draft before approving.':'');
  await refresh(true);return true;
 }catch(e){say(e.message);return false}
}
el('filter').onchange=el('search').oninput=()=>render();
el('sample').onclick=()=>action('sample');
el('upload').onclick=()=>el('file').click();
el('file').onchange=async e=>{const f=e.target.files[0];if(f)await action('import',{csv:await f.text()});e.target.value=''};
el('add').onclick=()=>el('dialog').showModal();el('cancel').onclick=()=>el('dialog').close();
el('form').onsubmit=async e=>{e.preventDefault();el('dialog').close();if(await action('add',Object.fromEntries(new FormData(e.target))))e.target.reset()};
el('run').onclick=()=>action(job.running?'stop':'run');

function reset(){
 writeRows(classify(parseCSV(sampleCSV)).map((r,i)=>({...r,id:i+1})));
 id=null;dirty=false;el('search').value='';el('filter').selectedIndex=0;
 say('');refresh(true);
}
el('health').onclick=()=>{if(confirm('Replace all browser demo records and edits with the eight fictional samples?'))reset()};
for(const key of ['approved','export'])el(key).onclick=e=>{
 e.preventDefault();const a=document.createElement('a');
 const rows=readRows().filter(r=>key==='export'||r.status==='Approved');
 if(!rows.length)return say('Approve a draft first.');
 a.download='LeadDesk-'+key+'.csv';a.href=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
};
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
if(readRows().length)refresh();else reset();
