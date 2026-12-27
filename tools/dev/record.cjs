// Films the real browser build: a bot plays through mouse and keyboard, game and server run K times slower, every frame is kept, ffmpeg speeds it up again (30 pictures a second, no sound).
//   PORT=3300 node tools/dev/record-server.mjs &   then   PORT=3300 K=10 node tools/dev/record.cjs <character> <out.mp4> [seconds]
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');const {execFileSync}=require('child_process');
const [,,CH,out,secs='20']=process.argv,PORT=+process.env.PORT||3300,K=+process.env.K||10,W=+process.env.W||1280,H=+process.env.H||720;
(async()=>{
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--mute-audio']});
const p=await b.newPage({viewport:{width:W,height:H}});p.on('pageerror',e=>console.log('PAGEERR '+e.message.slice(0,200)));
await p.addInitScript(()=>{const rn=performance.now.bind(performance),rd=Date.now,rs=setTimeout.bind(window),rc=clearTimeout.bind(window),rf=requestAnimationFrame.bind(window);
 let k=1,r0=rn(),v0=r0;const d0=rd()-r0,now=()=>v0+(rn()-r0)/k;performance.now=now;Date.now=()=>Math.round(d0+now());
 const live=new Map();let id=1e6;const arm=(i)=>{const t=live.get(i);if(!t)return;rc(t.h);t.h=rs(()=>{if(!live.has(i))return;if(t.at-now()>.5)return arm(i);if(t.every){t.at=Math.max(now(),t.at+t.ms);arm(i)}else live.delete(i);typeof t.f==='function'?t.f(...t.a):0},Math.max(0,(t.at-now())*k))};
 const mk=every=>(f,ms=0,...a)=>{const i=++id;ms=Math.max(every?1:0,+ms||0);live.set(i,{f,a,ms,every,at:now()+ms});arm(i);return i};
 window.setTimeout=mk(false);window.setInterval=mk(true);window.clearTimeout=window.clearInterval=i=>{const t=live.get(i);if(t){rc(t.h);live.delete(i)}else rc(i)};
 // pictures: when slow, the game may draw once per 1/30 s of game time and each drawing is kept
 let q=[],nid=0,due=0,on=false;const loop=()=>{rf(loop);const t=now();if(k>1&&t<due)return;due=Math.max(due+1000/30,t);const run=q;q=[];for(const c of run)c.f(t);
  if(window.REC&&run.length){const cv=document.querySelector('canvas');window.keepFrame(t,cv.toDataURL('image/jpeg',.9).slice(23))}};
 window.requestAnimationFrame=f=>{q.push({f,i:++nid});if(!on){on=true;rf(loop)}return nid};window.cancelAnimationFrame=i=>{q=q.filter(c=>c.i!==i)};
 window.SLOW=n=>{v0=now();r0=rn();k=n;due=0;for(const i of live.keys())arm(i)}});
const dir=out.replace(/\.mp4$/,'')+'_frames';fs.mkdirSync(dir,{recursive:true});const frames=[];
await p.exposeBinding('keepFrame',(_,t,d)=>{const f=path.join(dir,String(frames.length).padStart(5,'0')+'.jpg');fs.writeFileSync(f,Buffer.from(d,'base64'));frames.push([t,f])});
await p.goto('http://127.0.0.1:'+PORT+'/');await p.waitForFunction(()=>document.querySelector('#cover').classList.contains('done'),null,{timeout:240000});
await p.evaluate(()=>{const g=window.GameBridge;const T=window.T={ents:new Map(),me:{},ev:{},msgs:{},in:null,last:{},open:new Set(),t0:Date.now()};
 const r=g.receive.bind(g);g.receive=m=>{if(m.t==='snap'){for(let i=0;i<m.ents.length;i+=16)T.ents.set(m.ents[i],m.ents.slice(i,i+16));for(const id of m.gone||[])T.ents.delete(id);T.me=m.me||T.me;for(const e of m.ev||[]){const k=e.k==='fx'?'fx:'+e.s:e.k;T.ev[k]=(T.ev[k]||0)+1;if(e.k==='chest')T.open.add(e.a)}}else{T.msgs[m.t]=(T.msgs[m.t]||0)+1;T.last[m.t]=m;if(m.t==='chests')for(const i of m.open)T.open.add(i)}return r(m)};
 const s=g.connection.send.bind(g.connection);g.connection.send=m=>{if(m.t==='queue'&&window.MODE)m.mode=window.MODE;if(m.t==='queue'&&window.CHAR){m.charId=window.CHAR[0];m.loadout=window.CHAR.slice(1)}if(m.t==='input')T.in=m;else T.sent=[...(T.sent||[]),m.t+(m.op||'')];return s(m)};
 window.BOT=()=>{const c=document.querySelector('canvas');let btn=0;const down=new Set();const cx=innerWidth/2,cy=innerHeight/2;
 const mouse=(type,o={})=>c.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,clientX:cx,clientY:cy,screenX:cx,screenY:cy,buttons:btn,...o}));
 const press=(code,on)=>{if(on===down.has(code))return;on?down.add(code):down.delete(code);const key=code.replace('Key','').replace('Digit','').toLowerCase();(document.activeElement||document).dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,key:code==='Space'?' ':key,keyCode:code==='Space'?32:code.startsWith('Shift')?16:code.charCodeAt(code.length-1),bubbles:true}))};
 const button=(i,on)=>{const bit=[1,4,2][i];if(!!(btn&bit)===on)return;btn^=bit;mouse(on?'mousedown':'mouseup',{button:i})};
 const near=['warden','nyx'].includes(CH)?1.9:CH==='beastcaller'?9:8;let n=0,vx=0,vy=0,picked=0,stuck=0,lx=0,lz=0,side=0,foeId=0,avoid=new Map();
 setInterval(()=>{const I=T.in,w=g.motor.world||g.view?.world;if(!I||!w)return;n++;const me=T.me;const s=n*.04;
  if(T.last.offer&&picked!==T.last.offer.offerId&&n%50===49){press('Digit1',true);picked=T.last.offer.offerId;setTimeout(()=>press('Digit1',false),300)}
  if(!me.alive){for(const k of [...down])press(k,false);button(0,false);button(2,false);return}
  const my=T.ents.get(g.motor.you);let foe=null,fd=1e9,loot=null,ld=1e9;
  for(const r of T.ents.values()){if(r[0]===g.motor.you)continue;const d=Math.hypot(r[3]-I.x,r[5]-I.z);if((r[1]===1&&r[8]>0||r[1]===0&&my&&r[11]!==my[11]&&r[8]>0)&&r[13]!==10){const e=d-(r[0]===foeId?5:0);if(e<fd){fd=e;foe=r}}if(r[1]===5&&d<ld){ld=d;loot=r}}
  if(foe){foeId=foe[0];fd=Math.hypot(foe[3]-I.x,foe[5]-I.z)}
  let camp=null,kd=1e9;for(const k of w.camps||[]){if((avoid.get(k)||0)>n)continue;const d=Math.hypot(k.x-I.x,k.z-I.z);if(d<kd){kd=d;camp=k}}if(kd<7&&fd>30)avoid.set(camp,n+3000);
  let ch=null,cd=1e9;for(const k of w.chests){if(T.open.has(k.id)||(avoid.get(k.id)||0)>n||(me.gold||0)<[25,60,140][k.type])continue;const d=Math.hypot(k.x-I.x,k.z-I.z);if(d<cd){cd=d;ch=k}}
  const fight=foe&&fd<26;let goal=fight?[foe[3],foe[4],foe[5]]:ld<14?[loot[3],loot[4],loot[5]]:cd<45?[ch.x,ch.y,ch.z]:foe&&fd<70?[foe[3],foe[4],foe[5]]:camp?[camp.x,I.y,camp.z]:null;if(!goal)return;
  T.fight=fight&&fd<16;
  // the camera turns like a hand on a mouse: speeds up and slows down
  let a=Math.atan2(goal[0]-I.x,goal[2]-I.z)+(side>0?1:0)-I.yaw;a=Math.atan2(Math.sin(a),Math.cos(a))*57.3;if(side>0)side--;const dist=Math.max(2,Math.hypot(goal[0]-I.x,goal[2]-I.z));
  const e=((fight?Math.max(-.32,Math.min(.25,Math.atan2(goal[1]+.9-I.y-1.7,dist))):-.10)-I.pitch)*57.3;
  vx+=(Math.max(-9,Math.min(9,a*.22))-vx)*.35;vy+=(Math.max(-3,Math.min(3,e*.14))-vy)*.3;if(Math.abs(vx)+Math.abs(vy)>.05)mouse('mousemove',{movementX:vx/.085*.75,movementY:-vy/.085*.75});
  const use=!fight&&(ld<2||cd<2.6);press('KeyE',use);const far=dist>near+1.5,close=near>3&&dist<near-3;
  press('KeyW',!use&&far);press('KeyS',!!fight&&close);const st=fight&&!far?Math.sin(s*1.1):0;press('KeyA',st>.35);press('KeyD',st<-.35);
  const aimed=Math.abs(a)<14;button(0,!!fight&&aimed&&fd<(near<3?5:24));button(2,!!fight&&aimed&&fd<(near<3?9:18)&&n%75<6);
  press(['blackjack','beastcaller'].includes(CH)?'KeyF':'KeyR',!!fight&&aimed&&fd<13&&n%110>40&&n%110<48);press('ShiftLeft',(fight?fd>4&&n%130>90:n%160>150)&&n%130<97);press('Space',stuck>5||(!!fight&&n%190<4));
  if(n%15===0){const m=Math.hypot(I.x-lx,I.z-lz);lx=I.x;lz=I.z;if(m<.5&&!use&&far){if(++stuck>10){side=50;stuck=0;if(ch)avoid.set(ch.id,n+2000)}}else stuck=0}},40)}});
await p.evaluate(c=>{window.CH=c},CH);
const at=(x,y)=>p.mouse.click(x*W/800,y*H/450);
await p.waitForTimeout(4000);await at(163,340);await p.waitForTimeout(6000);
const d=await import(path.resolve(__dirname,'../../shared/data/index.js'));await p.evaluate(c=>{window.CHAR=c},[CH,...(process.env.LOADOUT?process.env.LOADOUT.split(','):d.defaultLoadout(CH))]);
await p.screenshot({path:out.replace('.mp4','_menu.png')});await at(692,396);
await p.waitForFunction(()=>window.GameBridge.motor.ready&&window.T.in,null,{timeout:200000});await at(400,225);
const slow=async n=>{await Promise.all([fetch('http://127.0.0.1:'+(PORT+1)+'/?k='+n),p.evaluate(v=>window.SLOW(v),n)])};
await slow(K);await p.evaluate(()=>{BOT();window.REC=true});
const t0=Date.now();let v=0;while(v<+secs&&Date.now()-t0<1.6e6){await p.waitForTimeout(3000);if(frames.length)v=(frames.at(-1)[0]-frames[0][0])/1000}
const s=await p.evaluate(()=>({hp:T.me.hp,alive:T.me.alive,kills:T.me.kills,lv:T.me.level,swing:T.ev['fx:swing'],hit:T.ev.hit,sent:T.sent}));await p.evaluate(()=>{window.REC=false});
await b.close();console.log(CH,frames.length,'pictures in',v.toFixed(1),'s of play,',((Date.now()-t0)/1000).toFixed(0),'s real',JSON.stringify(s).slice(0,200));
const list=frames.map(([t,f],i)=>`file '${path.resolve(f)}'\nduration ${(((frames[i+1]||[t+33])[0]-t)/1000).toFixed(4)}`).join('\n');fs.writeFileSync(dir+'/list.txt',list);
execFileSync('ffmpeg',['-y','-loglevel','error','-f','concat','-safe','0','-i',dir+'/list.txt','-vf','fps=30,format=yuv420p','-c:v','libx264','-crf','23','-preset','medium','-movflags','+faststart',out]);
})().catch(e=>{console.log('FAILED',e.message);process.exit(1)});
