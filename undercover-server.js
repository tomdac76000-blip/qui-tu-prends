import {buildPersonal,groupProfiles} from './undercover-personal.js';
import {randomBytes,randomInt} from 'node:crypto';
import {readFileSync} from 'node:fs';
const content=JSON.parse(readFileSync(new URL('./undercover-content.json',import.meta.url)));
const group=buildPersonal(groupProfiles,content);
Object.assign(content.characters,group.cards);
content.pairs.push(...group.pairs);
const uid=()=>randomBytes(20).toString('hex'),fail=m=>{throw Error(m);};
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
export function installUndercover(io){
 const ns=io.of('/undercover'),rooms=new Map();
 const online=p=>!!p&&(p.bot||p.sockets.size>0),alive=r=>r.players.filter(p=>!p.out),host=(r,p)=>{if(r.host!==p.id)fail('Seul l’hôte peut faire ça.');};
 const pool=r=>content.pairs.filter(q=>!r.used.includes(q.id));
 const card=(r,id)=>content.characters[id];
 const make=(name,bot=false)=>({id:uid(),token:uid(),name:String(name||'').trim().slice(0,20)||'Joueur',sockets:new Set(),out:false,bot});
 function view(r,p){return{code:r.code,me:p.id,host:r.host,demo:r.demo,phase:r.phase,round:r.round,available:pool(r).length,catalogSize:Object.keys(content.characters).length,players:r.players.map(x=>({id:x.id,name:x.name,online:online(x),out:x.out,bot:x.bot,ready:r.ready.includes(x.id)})),card:r.phase==='lobby'?null:card(r,p.id===r.undercover?r.pair.characters[1]:r.pair.characters[0]),turn:r.order?.[r.index]||null,clues:r.clues,myVote:r.votes[p.id]||null,voted:Object.keys(r.votes).length,eligible:alive(r).length,message:r.message,result:r.phase==='finished'?{winner:r.winner,undercover:r.undercover,civilian:card(r,r.pair.characters[0]),other:card(r,r.pair.characters[1]),links:r.pair.links}:null};}
 function broadcast(r){r.touched=Date.now();for(const p of r.players)for(const sid of p.sockets)ns.to(sid).emit('state',view(r,p));}
 function clues(r){r.phase='clues';r.round++;r.order=shuffle(alive(r).map(p=>p.id));r.index=0;r.votes={};}
 function verdict(r){const counts={};for(const id of Object.values(r.votes))counts[id]=(counts[id]||0)+1;const max=Math.max(0,...Object.values(counts)),top=Object.keys(counts).filter(id=>counts[id]===max);if(top.length!==1){r.message='Égalité : personne n’est éliminé. Un nouvel indice chacun.';clues(r);return;}const p=r.players.find(p=>p.id===top[0]);p.out=true;r.message=p.name+' est éliminé.';if(p.id===r.undercover){r.winner='civilians';r.phase='finished';}else if(alive(r).length<=2){r.winner='undercover';r.phase='finished';}else{r.message+=' C’était un civil. Nouveau tour.';clues(r);}}
 function progress(r){if(r.phase==='ready'&&r.players.every(p=>r.ready.includes(p.id)))clues(r);
 if(r.demo){if(r.phase==='clues'){while(r.index<r.order.length&&r.players.find(p=>p.id===r.order[r.index]).bot){r.clues.push({player:r.order[r.index],text:['Célèbre','Une équipe','Reconnaissable'][r.index%3],round:r.round});r.index++;}}if(r.phase==='vote')for(const p of alive(r).filter(p=>p.bot&&!r.votes[p.id])){const choices=alive(r).filter(x=>x.id!==p.id);r.votes[p.id]=choices[randomInt(choices.length)].id;}}
 if(r.phase==='clues'&&r.index>=r.order.length){r.phase='discussion';r.order=[];}
 if(r.phase==='vote'&&alive(r).every(p=>r.votes[p.id])){verdict(r);if(r.demo)progress(r);}
 }
 function detach(s){const r=rooms.get(s.data.ucCode),p=r?.players.find(p=>p.id===s.data.ucId);if(p){p.sockets.delete(s.id);if(!online(r.players.find(x=>x.id===r.host)))r.host=r.players.find(x=>!x.bot&&online(x))?.id||r.host;broadcast(r);}delete s.data.ucCode;delete s.data.ucId;}
 ns.on('connection',s=>{let hits=[];const on=(e,fn)=>s.on(e,(d={},ack)=>{try{hits=hits.filter(t=>Date.now()-t<10000);if(hits.length>=60)fail('Attends quelques secondes.');hits.push(Date.now());if(!d||typeof d!=='object')fail('Action invalide.');const result=fn(d);if(typeof ack==='function')ack({ok:true,...result});}catch(e){if(typeof ack==='function')ack({ok:false,error:e.message});}});
 const member=()=>{const r=rooms.get(s.data.ucCode),p=r?.players.find(p=>p.id===s.data.ucId);if(!p)fail('Rejoins un salon.');return[r,p];};
 function attach(r,p){if(s.data.ucCode)detach(s);s.data.ucCode=r.code;s.data.ucId=p.id;p.sockets.add(s.id);if(!online(r.players.find(x=>x.id===r.host)))r.host=p.id;broadcast(r);return{code:r.code,token:p.token};}
 on('create',d=>{if(rooms.size>=200)fail('Serveur complet.');const p=make(d.name);let code;do{code='U'+randomBytes(3).toString('hex').slice(0,4).toUpperCase();}while(rooms.has(code));const r={code,host:p.id,players:[p],demo:d.demo===true,phase:'lobby',used:[],round:0,ready:[],clues:[],votes:{},message:'',touched:Date.now()};if(r.demo)r.players.push(...['Pixel','Nova','Axel'].map(n=>make(n+' · bot',true)));rooms.set(code,r);return attach(r,p);});
 on('join',d=>{const r=rooms.get(String(d.code||'').trim().toUpperCase());if(!r)fail('Salon introuvable.');const old=r.players.find(p=>!p.bot&&p.token===d.token);if(old)return attach(r,old);if(r.demo)fail('Salon de test solo.');if(r.phase!=='lobby')fail('Partie déjà commencée.');if(r.players.length>=12)fail('Salon complet.');const p=make(d.name);r.players.push(p);return attach(r,p);});
 on('settings',()=>{fail('Tout est mélangé : les filtres de thèmes ont été retirés.');});
 on('setProfiles',()=>{fail('Les cartes du groupe sont déjà incluses automatiquement.');});
 on('resetPool',()=>{const[r,p]=member();host(r,p);if(r.phase!=='lobby')fail('Partie en cours.');r.used=[];broadcast(r);});
 on('start',()=>{const[r,p]=member();host(r,p);if(r.phase!=='lobby')fail('Partie déjà lancée.');if(r.players.length<3||r.players.some(p=>!online(p)))fail('Il faut 3 à 12 joueurs connectés. Retire les absents avant de lancer.');const options=pool(r);if(!options.length)fail('Toutes les associations ont été jouées. Renouvelle les paires.');const kinds=[...new Set(options.map(q=>q.kind||'classic'))],kind=kinds[randomInt(kinds.length)],choices=options.filter(q=>(q.kind||'classic')===kind),q=choices[randomInt(choices.length)];r.pair={...q,characters:shuffle(q.characters)};r.used.push(q.id);r.undercover=r.players[randomInt(r.players.length)].id;r.players.forEach(p=>p.out=false);r.phase='ready';r.ready=r.players.filter(p=>p.bot).map(p=>p.id);r.clues=[];r.votes={};r.order=[];r.round=0;r.message='';progress(r);broadcast(r);});
 on('ready',()=>{const[r,p]=member();if(r.phase!=='ready')fail('Distribution terminée.');if(!r.ready.includes(p.id))r.ready.push(p.id);progress(r);broadcast(r);});
 on('clue',d=>{const[r,p]=member();if(r.phase!=='clues'||r.order[r.index]!==p.id||p.out||d.round!==r.round)fail('Ce n’est pas ton tour.');const text=typeof d.text==='string'?d.text.trim():'';if(!text||text.length>80)fail('Un indice de 1 à 80 caractères.');r.clues.push({player:p.id,text,round:r.round});r.index++;progress(r);broadcast(r);});
 on('openVote',()=>{const[r,p]=member();host(r,p);if(r.phase!=='discussion')fail('Les indices ne sont pas terminés.');r.phase='vote';progress(r);broadcast(r);});
 on('vote',d=>{const[r,p]=member();if(r.phase!=='vote'||p.out||r.votes[p.id]||d.round!==r.round)fail('Vote indisponible.');if(!alive(r).some(x=>x.id===d.target)||d.target===p.id)fail('Choisis un autre joueur encore en jeu.');r.votes[p.id]=d.target;progress(r);broadcast(r);});
 on('skipOffline',()=>{const[r,p]=member();host(r,p);if(r.phase==='ready'){const absent=r.players.filter(p=>!online(p));if(!absent.length)fail('Personne n’est absent.');for(const x of absent)if(!r.ready.includes(x.id))r.ready.push(x.id);}else if(r.phase==='clues'){const x=r.players.find(p=>p.id===r.order[r.index]);if(!x||online(x))fail('Le joueur est connecté.');r.clues.push({player:x.id,text:'Absent — indice passé',round:r.round});r.index++;}else if(r.phase==='vote'){if(!alive(r).every(x=>r.votes[x.id]||!online(x)))fail('Des joueurs connectés doivent encore voter.');verdict(r);}else fail('Action indisponible.');progress(r);broadcast(r);});
 on('removeOffline',d=>{const[r,p]=member();host(r,p);if(r.phase!=='lobby')fail('Uniquement dans le salon.');const x=r.players.find(p=>p.id===d.id);if(!x||online(x)||x.id===p.id)fail('Joueur non retirable.');r.players=r.players.filter(p=>p!==x);broadcast(r);});
 on('restart',()=>{const[r,p]=member();host(r,p);if(r.phase!=='finished')fail('La partie n’est pas terminée.');r.phase='lobby';r.ready=[];r.clues=[];r.votes={};r.order=[];r.players.forEach(p=>p.out=false);r.message='';broadcast(r);});
 on('leave',()=>{const[r,p]=member();detach(s);if(r.phase==='lobby'&&!online(p)){r.players=r.players.filter(x=>x!==p);broadcast(r);}});s.on('disconnect',()=>detach(s));
 });
 const cleanup=setInterval(()=>{for(const[code,r]of rooms)if(!r.players.some(p=>p.sockets.size)&&Date.now()-r.touched>3600000)rooms.delete(code);},60000);cleanup.unref();
 return{rooms,close(){clearInterval(cleanup);}};
}
