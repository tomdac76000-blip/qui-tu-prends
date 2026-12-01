import assert from 'node:assert/strict';
import {io} from 'socket.io-client';
const base=process.argv[2]||'https://qui-tu-prends.onrender.com',ss=[];
const wait=async f=>{for(let n=0;n<400&&!f();n++)await new Promise(r=>setTimeout(r,100));assert.ok(f(),'État attendu en ligne');};
const send=(s,e,d={})=>new Promise((resolve,reject)=>s.timeout(12000).emit(e,d,(err,r)=>err?reject(err):r?.ok?resolve(r):reject(Error(r?.error||e))));
const connect=namespace=>{const s=io(base+namespace,{forceNew:true,reconnection:false});s.on('state',v=>s.state=v);ss.push(s);return s;};
try{
 const players=Array.from({length:4},()=>connect('/mieux'));await wait(()=>players.every(s=>s.connected));const h=players[0],made=await send(h,'create',{name:'Contrôle A'});for(let n=1;n<4;n++)await send(players[n],'join',{code:made.code,name:'Contrôle '+n});await wait(()=>players.every(s=>s.state?.players.length===4));assert.equal(h.state.themeOptions.length,72);await send(h,'start');const judges=[];
 for(let round=1;round<=4;round++){
  await wait(()=>players.every(s=>s.state.phase==='prepare'&&s.state.round===round));const j=players.find(s=>s.state.me===h.state.judge);judges.push(j.state.me);
  await send(j,'reference',{revision:j.state.revision,themeId:'mieux-18',text:'Gojo'});await wait(()=>players.every(s=>s.state.phase==='answer'));assert.ok(h.state.reference.image?.startsWith('data:image/'));
  const others=players.filter(s=>s!==j),hidden='Proposition cachée A '+round;await send(others[0],'answer',{revision:others[0].state.revision,text:hidden});await wait(()=>j.state.answered===1);assert.ok(!JSON.stringify(j.state).includes(hidden));
  for(let n=1;n<others.length;n++)await send(others[n],'answer',{revision:others[n].state.revision,text:'Proposition '+n});await wait(()=>players.every(s=>s.state.phase==='judge'));
  while(j.state.phase==='judge'){const revision=j.state.revision;await send(j,'decide',{revision,accepted:true});await wait(()=>j.state.revision>revision)}
  await wait(()=>h.state.phase==='result');await send(h,'next',{revision:h.state.revision});
 }
 await wait(()=>players.every(s=>s.state.phase==='finished'));assert.equal(new Set(judges).size,4);assert.ok(h.state.players.every(p=>p.score===3));assert.equal(h.state.history.length,4);
 const cl=connect('/classe');await wait(()=>cl.connected);await send(cl,'create',{name:'Contrôle thèmes'});assert.equal(cl.state.themeOptions.length,86);assert.ok(cl.state.themeOptions.some(t=>t.id==='precise-1'));
 for(const s of ss)await send(s,'leave');console.log(JSON.stringify({ok:true,clients:4,rounds:4,judges:4,scoreEach:3,faisMieuxThemes:72,classeThemes:86}));
}finally{ss.forEach(s=>s.disconnect());}
