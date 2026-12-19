'use strict';
const items=['Food packets','Water bottles','Blankets','Hygiene kits','Chargers','Stationery kits'];
const roles=['Coordinator','Provider','Requester','Volunteer'];
const zones=['Zone A','Zone B','Zone C','Zone D'];
const levels=['Normal','Medium','High'];
function check(value,msg='This action is unavailable. Refresh your view.'){if(!value)throw Error(msg)}
function label(v){check(typeof v==='string'&&v.trim().length>0&&v.length<=36,'Enter a name (1–36 characters).');return v.trim()}
function log(s,icon,text){s.log.unshift({icon,text,time:Date.now()});s.log.length=Math.min(s.log.length,60)}
function fresh(demo=true,name='Community Relief Camp'){
 const s={name:label(name),demo,ended:false,offers:[],needs:[],tasks:[],log:[],rev:1};
 if(demo){
  const p={id:'sample1',name:'Asha',role:'Provider'},r={id:'sample2',name:'Mira',role:'Requester'};
  for(const [c,n] of [[0,50],[0,20],[1,30],[2,15]])act(s,p,{op:'offer',c,n,z:c===2||n===20?1:0});
  for(const [c,n,l,z] of [[0,30,2,2],[0,25,1,1],[1,30,1,2],[2,10,2,3],[0,25,0,3]]){
   act(s,r,{op:'need',c,n,z,l});
   act(s,{id:'host',name:'Host',role:roles[0]},{op:'approve',id:s.needs.length-1,l})
  }
  for(const t of s.tasks){t.v='sample3'; t.by='Ravi';t.state=3}
  s.log=[];
  log(s,'Package','Asha contributed 70 food packets');
  log(s,'CheckCheck','Mira confirmed receipt of 30 water bottles');
  log(s,'CheckCheck','Ravi delivered 10 blankets to Zone D');
  log(s,'Truck','Mira received 15 of 25 food packets in Zone D');
  log(s,'Radar','Zone D still needs 10 food packets');
 }return s
}
function amount(s,r,min=0){return s.tasks.reduce((a,t)=>a+(t.r===r.id&&t.state>=min?t.n:0),0)}
function stats(s){return items.map((name,c)=>{
 const rr=s.needs.filter(r=>r.c===c&&r.ok),total=rr.reduce((a,r)=>a+r.n,0),covered=rr.reduce((a,r)=>a+amount(s,r),0),done=rr.reduce((a,r)=>a+amount(s,r,3),0),free=s.offers.filter(o=>o.c===c).reduce((a,o)=>a+o.left,0);
 return {c,name,total,covered,done,free,missing:total-covered,pct:total?+(covered*100/total).toFixed(1):0}
})}
function match(s){
 const queue=s.needs.filter(r=>r.ok).sort((a,b)=>b.l-a.l||a.id-b.id);
 for(const r of queue){
 let left=r.n-amount(s,r);
 for(const o of s.offers.filter(o=>o.c===r.c&&o.left).sort((a,b)=>Number(b.z===r.z)-Number(a.z===r.z)||a.id-b.id)){
 if(!left)break;
 const n=Math.min(left,o.left);o.left-=n;left-=n;
 s.tasks.push({id:s.tasks.length,r:r.id,o:o.id,n,state:0});
 log(s,'Route','Reserved '+n+' '+items[r.c].toLowerCase()+' for '+zones[r.z]+' · '+levels[r.l]+' priority')
 }
 }
}
function act(s,p,a){
 const {op,c,z,n,l,id}=a;
 const host=p.role===roles[0];
 check(!s.ended,'Session ended.');
 if(op==='offer'||op==='need'){
 check(p.role===roles[op==='offer'?1:2]);
 check(Number.isInteger(n)&&n>=1&&n<=10000,'Quantity must be 1–10,000.');
 check(Number.isInteger(c)&&items[c]&&Number.isInteger(z)&&zones[z]);
 const base={c,z,n,owner:p.id,name:p.name};
 if(op==='offer'){
 s.offers.push({...base,id:s.offers.length,left:n});
 log(s,'Package',p.name+' added '+n+' '+items[c].toLowerCase());
 match(s)
 }else{
 check(Number.isInteger(l)&&levels[l]);
 s.needs.push({...base,id:s.needs.length,l,ok:false});
 log(s,'ClipboardList',p.name+' requested '+n+' '+items[c].toLowerCase())
 }
 }else if(op==='approve'){
 const r=s.needs[id];check(host&&r&&!r.ok&&Number.isInteger(l)&&levels[l]);r.l=l;r.ok=true;
 log(s,'BadgeCheck','Approved request #'+(r.id+1)+' · '+levels[l]+' priority');match(s)
 }else if(op==='end'){
 check(host);s.ended=true;log(s,'Flag','Coordinator closed this session')
 }else{
 check(Number.isInteger(id));const t=s.tasks[id];check(t);
 const r=s.needs[t.r];
 if(op==='claim'){check(p.role===roles[3]&&t.state===0,'This task is already assigned or unavailable.');t.v=p.id;t.by=p.name}
 else if(op==='pickup'){check(p.role===roles[3]&&p.id===t.v&&t.state===1)}
 else if(op==='confirm'){check(t.state===2&&p.role===roles[2]&&p.id===r.owner)}
 else throw Error('Unknown action');
 t.state++;log(s,['','Hand','Truck','CheckCheck'][t.state],p.name+['',' claimed ',' picked up ',' confirmed receipt of '][t.state]+t.n+' '+items[r.c].toLowerCase())
 }
 s.rev++;return s
}
if(typeof module!=='undefined')module.exports={act,fresh,label,check,roles,stats}
