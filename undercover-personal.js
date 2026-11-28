import {randomBytes} from 'node:crypto';
const clean=s=>String(s??'').trim(),norm=s=>clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const xml=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function imageFor(name){const lines=name.match(/.{1,18}(?:\s|$)|.{1,18}/g)||[name];const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="460"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#30436b"/><stop offset="1" stop-color="#10152d"/></linearGradient></defs><rect width="360" height="460" rx="18" fill="url(#g)"/><rect x="14" y="14" width="332" height="432" rx="12" fill="none" stroke="#92b6ef" opacity=".5"/><circle cx="180" cy="160" r="48" fill="#b8cff0"/><path d="M85 300q0-90 95-90t95 90" fill="#b8cff0"/>${lines.slice(0,3).map((line,i)=>`<text x="180" y="${350+i*30}" text-anchor="middle" fill="white" font-family="Arial" font-size="25" font-weight="bold">${xml(line.trim())}</text>`).join('')}</svg>`;return 'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');}
export function buildPersonal(input,bank){
 if(!Array.isArray(input)||input.length>30)throw Error('Maximum 30 cartes perso par salon.');
 const tags=new Set(bank.associationGroups.flatMap(g=>g.tags)),names=new Set();
 const profiles=input.map(p=>{if(!p||typeof p.name!=='string')throw Error('Nom de carte invalide.');const name=clean(p.name);if(!name||name.length>50||names.has(norm(name)))throw Error('Chaque carte doit avoir un nom unique de 1 à 50 caractères.');names.add(norm(name));if(!Array.isArray(p.tags)||!p.tags.length||p.tags.length>8||p.tags.some(t=>!tags.has(t)))throw Error('Choisis entre 1 et 8 traits proposés.');const imageUrl=clean(p.imageUrl||'');if(imageUrl){let url;try{url=new URL(imageUrl)}catch{throw Error('Lien d’image invalide.')}if(url.protocol!=='https:'||url.username||url.password||imageUrl.length>2048)throw Error('Utilise un lien d’image HTTPS.');}return{id:'private-'+randomBytes(12).toString('hex'),name,tags:[...new Set(p.tags)],imageUrl};});
 const cards=Object.fromEntries(profiles.map(p=>[p.id,{id:p.id,name:p.name,universe:'Les potes',category:'personal',image:p.imageUrl||imageFor(p.name),source:null}])),pairs=[],seen=new Set();
 for(const group of bank.associationGroups){const matching=profiles.filter(p=>p.tags.some(t=>group.tags.includes(t)));for(const p of matching){for(const other of [...group.characters,...matching.filter(x=>x!==p).map(x=>x.id)]){const key=[p.id,other].sort().join('|');if(seen.has(key))continue;seen.add(key);pairs.push({id:key,characters:[p.id,other],links:group.label.split(', '),kind:'personal'});}}}
 return{profiles,cards,pairs};
}

// Cartes du groupe, incluses dans chaque salon sans configuration.
export const groupProfiles=[
 {name:'Tom',tags:['gourmand','rond','provocateur']},
 {name:'Aymerick',tags:['muscle','force']},
 {name:'Romain',tags:['cheveux longs','postier','gaffe']},
 {name:'Théo',tags:['professeur','gaffe']},
 {name:'Imrane',tags:['humour noir','provocateur']}
];
