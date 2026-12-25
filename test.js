const assert=require('node:assert/strict'),fs=require('node:fs'),{parseCSV,clean,classify,draft,csv}=require('./engine');
(async()=>{
 const data=fs.readFileSync(__dirname+'/Prospects.csv','utf8'),rows=classify(parseCSV(data));
 assert.deepEqual(rows.map(r=>r.status),['Ready','Ready','Ready','Duplicate','Suppressed','Low fit','Research','Low fit']);
 assert.equal(classify([clean({...rows[0],opt_out:''})])[0].status,'Research');
 assert(classify([rows[0],{...rows[0],opt_out:'yes'}]).every(r=>r.status==='Suppressed'));
 assert.equal(parseCSV(data.replace('Cedar Pantry','Cedar, ""Pantry""'))[0].company,'Cedar, "Pantry"');
 assert.throws(()=>parseCSV('bad header'));
 assert(csv([{company:'=test'}]).includes("'=test"));
 const mock=question=>async()=>({ok:true,json:async()=>({response:JSON.stringify({question})})});
 const a=await draft(rows[1],mock('How do you integrate orders across regions?'));
 assert.equal(a.origin,'Ollama');assert(a.body.includes('Hillcrest Foods'));
 for(const bad of ['How do you send us your inventory plan??','Can you confirm current inventory levels?','How do you track orders?']){
 assert.equal((await draft(rows[2],mock(bad))).origin,'Template')}
 assert.equal((await draft(rows[0],async()=>{throw Error('offline')})).origin,'Template');
 console.log('Passed • qualification, opt-outs, CSV, spreadsheet formula escaping, Ollama responses, fallback and offline drafting');
})().catch(e=>{console.error(e);process.exitCode=1})
