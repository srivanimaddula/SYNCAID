// Run with node test.js. Uses a short-lived loopback server and fictional records.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {act,fresh,stats}=require('./engine');
const {spawn}=require('node:child_process');
const url='http://127.0.0.1:17867';
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
const server=spawn(process.execPath,['server.js'],{cwd:__dirname,env:{...process.env,SYNC_TEST:'yes',PORT:17867,SYNC_IP:'127.0.0.1'}});
server.stderr.pipe(process.stderr);
let timeout=setTimeout(()=>{server.kill();process.exit(1)},12000);
const js=fs.readFileSync(__dirname+'/index.html','utf8').split('<script>')[1].split('</script>')[0];
async function client(solo=false){
 let cookie='',elements={},events,storage={};
 const ctx=vm.createContext({console,document:{getElementById(id){return elements[id]??={hidden:false,showModal(){this.open=true},close(){this.open=false}}}},
 location:{protocol:solo?'file:':'http:',port:'17867',pathname:'/',hash:'',replace(){}},history:{replaceState(){}},setTimeout(){},clearTimeout(){},
 localStorage:{setItem(k,x){storage[k]=x},getItem(k){return storage[k]}},
 fetch:async (path,opt)=>{
 const res=await fetch(url+path,{...opt,headers:{...opt.headers,cookie,origin:url}});
 if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
 return res
 },
 EventSource:class{
 constructor(){
 this.abort=new AbortController();events=this;
 fetch(url+'/events',{headers:{cookie},signal:this.abort.signal}).then(async res=>{
 let buf='';for await (const chunk of res.body){
 buf+=Buffer.from(chunk).toString();let parts=buf.split('\n\n');buf=parts.pop();
 for(let row of parts)if(row.startsWith('data: '))this.onmessage({data:row.slice(6)})
 }
 }).catch(e=>{if(e.name!=='AbortError')console.error(e)})
 }
 addEventListener(){}close(){this.abort.abort()}
 }});
 const run=x=>vm.runInContext(x,ctx);
 run(js);await wait(70);
 return {run,html:()=>elements.root.innerHTML,close:()=>events?.close()}
}
async function test(){
 let d=await client(true);
 assert.match(d.html(),/87.5%/);
 d.run('showEntry(1,0,10)');assert.match(d.run('modal.innerHTML'),/Confirm contribution/);
 await d.run("me=personas[1];run({op:'offer',n:10,c:0,z:0})");
 for(let i=0;i<3;i++)d.run('taskStep(s.tasks.length-1)');
 assert.match(d.html(),/80 delivered/);d.run('go(1);go(2);go(0);review(1);guide();newRoom()');
 console.log('PASS solo rendering, roles and delivery');
 const host=await client();let code=host.run('room.code');assert(code);
 const qr=await host.run('api({op:"qr",ip:"127.0.0.1"})');assert(qr.length>20);
 async function join(i,mira=false){
 const q=await client();await q.run('run({op:"join",name:"Test",code:"'+code+'",role:roles['+i+'],mira:'+mira+'})');return q
 }
 const p=await join(1),r=await join(2,true),v=await join(3),w=await join(3);
 const all=[host,p,r,v,w];await wait(120);
 for(const q of all){assert.match(q.html(),/87.5%/);assert.equal(q.run('room.online'),5)}
 await p.run('run({op:"offer",c:0,z:0,n:10})');await wait(120);
 for(const q of all){assert.match(q.html(),/100%/);assert.match(q.html(),/70 delivered/)}
 console.log('PASS QR matrix, 5 separate cookie sessions, live streamed allocation');
 let id=v.run('s.tasks.length-1');
 const request=(q,op)=>q.run('api({op:"'+op+'",rev:s.rev,id:'+id+'})');
 let race=await Promise.allSettled([request(v,'claim'),request(w,'claim')]);assert.equal(race.filter(t=>t.status==='fulfilled').length,1);
 await wait(100);let volunteer=race[0].status==='fulfilled'?v:w;
 await request(volunteer,'pickup');await wait(100);
 await assert.rejects(request(p,'confirm'));await request(r,'confirm');await wait(100);
 await assert.rejects(request(r,'confirm'));
 for(const q of all)assert.match(q.html(),/80 delivered/);
 console.log('PASS simultaneous claims, unauthorized and duplicate confirmations');
 w.close();await wait(80);w.run('stream()');await wait(100);assert.match(w.html(),/80 delivered/);assert(w.run('online'));
 await r.run('run({op:"need",c:2,z:2,l:1,n:10})');await wait(90);
 await host.run('run({op:"approve",id:s.needs.length-1,l:2})');await wait(100);assert.match(p.html(),/5 more blankets/);
 await host.run('run({op:"end"})');await wait(100);await assert.rejects(p.run('api({op:"offer",c:0,z:0,n:2,rev:s.rev})'));
 console.log('PASS reconnect, new request, partial coverage, room closure');
 for(const q of all)q.close();
}
server.stdout.once('data',()=>test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{clearTimeout(timeout);server.kill()}))
