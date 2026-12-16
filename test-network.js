const assert=require('node:assert/strict');
const {defaults}=require('./rules');
const url='http://127.0.0.1:'+(process.env.PORT||3000);
async function req(path,body){const r=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const v=await r.json();assert.ok(r.ok,JSON.stringify(v));return v;}
(async()=>{const user=await req('/api/room',{action:'create',mode:'1v1',build:{attrs:defaults,h:74,w:190,span:77}});try{const packet={code:user.code,token:user.token,key:'w'};const early=await req('/api/input',{...packet,seq:2,down:false});assert.equal(early.ack,0);const recovered=await req('/api/input',{...packet,seq:1,down:true});assert.equal(recovered.ack,2);const repeated=await req('/api/input',{...packet,seq:1,down:true});assert.equal(repeated.ack,2);console.log('PASS: out-of-order inputs buffered, ordered, and duplicates ignored');}finally{await req('/api/leave',user);}})().catch(e=>{console.error(e);process.exitCode=1;});
