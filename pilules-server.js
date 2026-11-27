import {randomBytes,randomInt} from 'node:crypto';
import {pillCategories} from './pilules-content.js';
const uid=()=>randomBytes(18).toString('hex'),fail=m=>{throw Error(m)},clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
export function makePillDeck(categories,rounds){
 const selected=pillCategories.filter(c=>categories.includes(c.id)),used=new Set(),deck=[];if(!selected.length)fail('Choisis au moins un thème.');
 let order=[];for(let i=0;i<rounds;i++){if(!order.length)order=shuffle(selected);const c=order.pop();let card,key,tries=0;do{const items=shuffle(c.items).slice(0,8);card={category:c.id,label:c.label,red:items.slice(0,4),blue:items.slice(4)};key=c.id+':'+items.slice().sort().join('|');if(++tries>200)fail('Impossible de préparer les lots.')}while(used.has(key));used.add(key);deck.push(card)}return deck;
}
export function installPilules(io){
 const ns=io.of('/pilules'),rooms=new Map(),online=p=>p.bot||p.sockets.size>0;
 const options=pillCategories.map(({id,label,items})=>({id,label,count:items.length}));
 function view(r,p){return {code:r.code,me:p.id,host:r.host,demo:r.demo,phase:r.phase,revision:r.revision,round:r.index+1,rounds:r.rounds,categories:r.categories,options,current:['vote','result'].includes(r.phase)?r.deck[r.index]:null,myVote:r.votes[p.id]??null,votes:r.phase==='result'?r.votes:null,history:r.history,players:r.players.map(x=>({id:x.id,name:x.name,online:online(x),bot:x.bot,done:Object.hasOwn(r.votes,x.id)}))};}
 function emit(r){r.touched=Date.now();for(const p of r.players)for(const sid of p.sockets)ns.to(sid).emit('state',view(r,p));}
 function reveal(r){r.phase='result';r.history.push({...r.deck[r.index],votes:{...r.votes}});r.revision++;}
 function detach(s){const r=rooms.get(s.data.pillCode),p=r?.players.find(p=>p.id===s.data.pillId);if(p){p.sockets.delete(s.id);if(!r.players.some(x=>x.id===r.host&&online(x)))r.host=r.players.find(x=>!x.bot&&online(x))?.id||r.host;emit(r)}delete s.data.pillCode;delete s.data.pillId;}
 ns.on('connection',s=>{
  let hits=[];const on=(event,fn)=>s.on(event,(d={},ack)=>{try{hits=hits.filter(t=>Date.now()-t<10000);if(hits.length>=80)fail('Attends quelques secondes.');hits.push(Date.now());if(!d||typeof d!=='object'||Array.isArray(d))fail('Action invalide.');const result=fn(d);if(typeof ack==='function')ack({ok:true,...result});}catch(e){if(typeof ack==='function')ack({ok:false,error:e.message});}});
  const member=()=>{const r=rooms.get(s.data.pillCode),p=r?.players.find(x=>x.id===s.data.pillId);if(!p)fail('Rejoins un salon.');return[r,p]},host=(r,p)=>{if(r.host!==p.id)fail('Réservé à l’hôte.')},phase=(r,v)=>{if(r.phase!==v)fail('Cette étape est terminée.')},fresh=(r,d)=>{if(r.revision!==d.revision)fail('La manche a changé.');};
  const player=(name,bot=false)=>({id:uid(),token:uid(),name:clean(name,20)||'Joueur',bot,sockets:new Set()});
  function attach(r,p){if(s.data.pillCode===r.code&&s.data.pillId===p.id){emit(r);return{code:r.code,token:p.token}}if(s.data.pillCode)detach(s);s.data.pillCode=r.code;s.data.pillId=p.id;p.sockets.add(s.id);if(!r.players.some(x=>x.id===r.host&&online(x)))r.host=p.id;emit(r);return{code:r.code,token:p.token};}
  on('create',d=>{if(rooms.size>=200)fail('Serveur complet.');const p=player(d.name);let code;do{code='R'+randomBytes(3).toString('hex').slice(0,4).toUpperCase()}while(rooms.has(code));const r={code,host:p.id,players:[p],demo:d.demo===true,phase:'lobby',revision:0,index:-1,rounds:10,categories:['anime','jv','series','disney','dessins','films','plats'],deck:[],votes:{},history:[],touched:Date.now()};if(r.demo)r.players.push(player('Sam · bot',true),player('Léa · bot',true));rooms.set(code,r);return attach(r,p);});
  on('join',d=>{const r=rooms.get(clean(d.code,5).toUpperCase());if(!r)fail('Salon introuvable.');const existing=r.players.find(p=>!p.bot&&p.token===d.token);if(existing)return attach(r,existing);if(r.demo)fail('Ce salon est un test solo.');phase(r,'lobby');if(r.players.length>=16)fail('Salon complet.');const p=player(d.name);r.players.push(p);return attach(r,p);});
  on('settings',d=>{const[r,p]=member();host(r,p);phase(r,'lobby');if(![5,10,20,30].includes(d.rounds)||!Array.isArray(d.categories)||!d.categories.length||d.categories.some(id=>!options.some(c=>c.id===id)))fail('Choisis un nombre de manches et au moins un thème.');r.rounds=d.rounds;r.categories=[...new Set(d.categories)];emit(r);});
  on('start',()=>{const[r,p]=member();host(r,p);phase(r,'lobby');if(r.players.length<2||r.players.some(x=>!online(x)))fail('Il faut 2 à 16 joueurs connectés.');r.deck=makePillDeck(r.categories,r.rounds);r.history=[];r.votes={};r.index=0;r.phase='vote';r.revision++;emit(r);});
  on('vote',d=>{const[r,p]=member();phase(r,'vote');fresh(r,d);if(!['red','blue'].includes(d.choice)||Object.hasOwn(r.votes,p.id))fail('Choix invalide ou déjà validé.');r.votes[p.id]=d.choice;for(const b of r.players.filter(x=>x.bot))r.votes[b.id]=randomInt(2)?'red':'blue';if(r.players.every(x=>Object.hasOwn(r.votes,x.id)))reveal(r);emit(r);});
  on('skipAbsent',d=>{const[r,p]=member();host(r,p);phase(r,'vote');fresh(r,d);if(r.players.some(x=>online(x)&&!Object.hasOwn(r.votes,x.id)))fail('Les joueurs connectés doivent choisir.');for(const x of r.players)if(!Object.hasOwn(r.votes,x.id))r.votes[x.id]='absent';reveal(r);emit(r);});
  on('next',d=>{const[r,p]=member();host(r,p);phase(r,'result');fresh(r,d);r.index++;r.votes={};r.phase=r.index>=r.deck.length?'finished':'vote';r.revision++;emit(r);});
  on('restart',()=>{const[r,p]=member();host(r,p);phase(r,'finished');r.phase='lobby';r.index=-1;r.deck=[];r.history=[];r.votes={};r.revision++;emit(r);});
  on('remove',d=>{const[r,p]=member();host(r,p);phase(r,'lobby');const target=r.players.find(x=>x.id===d.target);if(!target||online(target)||target.id===p.id)fail('Seul un joueur absent peut être retiré.');r.players=r.players.filter(x=>x!==target);emit(r);});
  on('leave',()=>{const[r,p]=member();detach(s);if(r.phase==='lobby'&&!online(p)){r.players=r.players.filter(x=>x!==p);emit(r);}});s.on('disconnect',()=>detach(s));
 });
 const timer=setInterval(()=>{for(const[code,r]of rooms)if(!r.players.some(p=>!p.bot&&online(p))&&Date.now()-r.touched>3600000)rooms.delete(code)},60000);timer.unref();return{rooms,close:()=>clearInterval(timer)};
}
