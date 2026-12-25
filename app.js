const el=id=>document.getElementById(id);
let rows=[],id,job={},dirty=false,last='',message='',health='';
async function api(path,data){
 const r=await fetch('/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-LeadDesk':'local'},body:JSON.stringify(data)});
 const result=await r.json();if(!r.ok)throw Error(result.error);return result;
}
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
  const a=document.createElement('a');a.href=r.source;a.target='_blank';a.rel='noreferrer';a.textContent=new URL(r.source).hostname==='example.org'?'Fictional sample source':'Check source ↗';panel.append(a);
 }
 if(!r.subject)return;
 panel.insertAdjacentHTML('beforeend','<label>Subject<input maxlength="160" id="subject"></label><label>Email draft<textarea maxlength="4000" id="body"></textarea></label><div class="actions"><button id="save">Save for review</button><button id="retry">Regenerate</button><button id="approve" class="primary">Approve locally</button></div>');
 for(const k of ['subject','body']){el(k).value=r[k];el(k).oninput=()=>dirty=true;el(k).disabled=job.running}
 for(const k of ['save','approve','retry'])el(k).disabled=job.running;
 el('retry').hidden=r.status==='Approved';el('retry').onclick=()=>{if(confirm('Replace this draft with a new one?'))action('run',{id})};
 for(const k of ['save','approve'])el(k).onclick=()=>action('save',{id,subject:el('subject').value,body:el('body').value,approve:k==='approve'});
}
async function refresh(force=false){
 try{
  const data=await api('state');let next=JSON.stringify(data);
  if(!force&&last===next)return;
  if(job.running&&!data.job.running)message='Batch finished · '+data.job.done+' drafts processed. Check the question source on each draft.';
  last=next;rows=data.rows;job=data.job;render();
 }catch(e){note('Start LeadDesk in Terminal and refresh this page. '+e.message)}
}
async function action(path,data={}){
 if(path!=='save'&&!discard())return;
 try{
  await api(path,data);dirty=false;
  if(['add','import','sample','run'].includes(path)){el('filter').selectedIndex=0;el('search').value=''}
  say(path==='save'?'Saved locally. No email sent.':path==='run'?'Generating drafts…':'');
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
el('health').onclick=async()=>{try{health=(await api('health')).state;el('health').textContent='● '+health+' · 1B';render()}catch{note('Cannot reach local server.')}};
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
refresh();el('health').click();setInterval(()=>refresh(),1800);
