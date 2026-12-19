// One trusted LAN demo room per process. In-memory, synchronous mutations.
const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),crypto=require('node:crypto');
const {fresh,act,roles,label,check}=require('./engine');
const QR=require('./QRCode');
const port=Number(process.env.PORT||8787);
const html=fs.readFileSync(__dirname+'/index.html');
const random=()=>crypto.randomBytes(24).toString('hex');
let addresses=[];try{addresses=Object.values(os.networkInterfaces()).flat().filter(x=>x.family==='IPv4'&&!x.internal).map(x=>x.address)}catch{console.log('Cannot list network interfaces. Set SYNC_IP to your Wi-Fi IPv4 address.')};if(require('node:net').isIPv4(process.env.SYNC_IP))addresses=[process.env.SYNC_IP];
const hosts=new Set(['localhost','127.0.0.1',...addresses].map(ip=>ip+':'+port));
let state=fresh(), code, tickets=new Map(),clients=new Map(),admin;
function invite(){code=crypto.randomBytes(3).toString('hex').toUpperCase()}
invite();
function send(res,value){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(value))}
function qr(url){let q=new QR(0,0);q.addData(url);q.make();return q.modules}
function snapshot(token){
 const who=tickets.get(token);check(who,'Please join again.');
 const host=who.role===roles[0];
 const online=new Set([...clients.values()]).size;
 return {state,who,online,canBeMira:state.demo&&![...tickets.values()].some(p=>p.id==='sample2'),...(host?{code,addresses}:{})}
}
function publish(){for(const [res,t] of clients)res.write('data: '+JSON.stringify(snapshot(t))+'\n\n')}
setInterval(()=>{for(const res of clients.keys())res.write(': keepalive\n\n')},15000).unref();
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('X-Frame-Options','DENY');
 const token=(req.headers.cookie||'').match(/(?:^|; )sa=([a-f0-9]+)/)?.[1];
 const local=['127.0.0.1','::1'].includes(req.socket.remoteAddress);
 try{
 check(hosts.has(req.headers.host),'Use a listed address.');
 if(req.url==='/'&&req.method==='GET'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html)}
 if(req.url==='/events'&&tickets.has(token)&&req.method==='GET'){
 res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'});
 clients.set(res,token);res.on('close',()=>{clients.delete(res);publish()});publish();return
 }
 check(req.url==='/action'&&req.method==='POST'&&req.headers.origin==='http://'+req.headers.host&&req.headers['content-type']==='application/json');
 let data=''; for await(const part of req){data+=part;check(data.length<3000)}
 const a=JSON.parse(data),p=tickets.get(token);
 function login(who){
 const t=random();tickets.set(t,who);res.setHeader('Set-Cookie','sa='+t+'; HttpOnly; SameSite=Strict; Path=/');
 send(res,snapshot(t));publish()
 }
 if(a.op==='hello'){
 if(p)return send(res,snapshot(token));
 if(local&&!admin){admin=true;return login({role:roles[0],id:'host',name:'Host'})}
 return send(res,{join:true,demo:state.demo})
 }
 if(a.op==='join'){
 check(!p&&!state.ended&&a.code===code,'Check the room code or ask the host for a new link.');
 check(roles.slice(1).includes(a.role));let id=random().slice(0,16),name=label(a.name);
 if(a.mira){check(state.demo&&a.role===roles[2]&&![...tickets.values()].some(x=>x.id==='sample2'),'Mira is already connected. Join with your own name.');id='sample2';name='Mira'}
 return login({id,name,role:a.role})
 }
 check(p,'Please reload and join again.');
 if(a.op==='qr'){check(p.id==='host'&&addresses.includes(a.ip));return send(res,qr('http://'+a.ip+':'+port+'/#'+code))}
 if(a.op==='leave'){
 check(p.id!=='host');tickets.delete(token);
 for(const [r,t] of clients)if(t===token){clients.delete(r);r.end()}
 publish();return send(res,{})
 }
 if(a.op==='new'){
 check(p.id==='host');const next=fresh(!!a.demo,a.demo?'Community Relief Camp':a.name);
 state=next;invite();tickets=new Map([[token,p]]);
 for(const [r,t] of clients)if(t!==token){clients.delete(r);r.write('event: reset\ndata: new\n\n');r.end()}
 }else{check(a.rev===state.rev,'The room changed. Check the latest values and try again.');act(state,p,a)}
 publish();send(res,snapshot(token))
 }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}))}
});
server.on('error',e=>console.error(e.message+'\nIf busy, close the earlier SyncAid server or set PORT=8788.'));
server.listen(port,process.env.SYNC_TEST?'127.0.0.1':'0.0.0.0',()=>{console.log('Host: http://127.0.0.1:'+port+'\nPhones: '+addresses.map(a=>'http://'+a+':'+port).join(' or ')+'\nCtrl+C stops this private network demo and clears the room.');
if(process.platform==='win32'&&!process.env.SYNC_TEST)require('node:child_process').exec('start "" http://127.0.0.1:'+port)})
