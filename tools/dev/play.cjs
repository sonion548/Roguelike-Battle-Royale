// Plays the real browser build by itself, only through mouse and keyboard events. Start the server first (PORT=3200 npm start).
//   PORT=3200 node tools/dev/play.cjs <out prefix> [seconds] [mode 0 solo .. 4 duel] [screenshot every s]
// CHAR=blackjack plays another character, MODE=cup2 another mode (names in shared/constants.js). Prints one line of state per screenshot, then all events, messages and page errors. STOP=1 ends after the result.
const {chromium}=require('playwright');const [,,out,secs='300',mode='0',every='20']=process.argv;
(async()=>{
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage({viewport:{width:800,height:450}});const logs=new Map();const log=x=>logs.set(x,(logs.get(x)||0)+1);
p.on('pageerror',e=>log('PAGEERR '+e.message.slice(0,500)));p.on('console',m=>{const x=m.text();if(/error|exception|warn|missing/i.test(m.type()+x)&&!/GL_|memorysetup|not supported on this GPU|ERROR: Shader/.test(x))log(x.slice(0,400))});
await p.goto('http://127.0.0.1:'+(process.env.PORT||3200)+'/');await p.waitForFunction(()=>document.querySelector('#cover').classList.contains('done'),null,{timeout:180000});
await p.evaluate(()=>{const g=window.GameBridge;const T=window.T={ents:new Map(),me:{},ev:{},msgs:{},in:null,last:{},open:new Set(),t0:Date.now()};
 const r=g.receive.bind(g);g.receive=m=>{if(m.t==='snap'){for(let i=0;i<m.ents.length;i+=16)T.ents.set(m.ents[i],m.ents.slice(i,i+16));for(const id of m.gone||[])T.ents.delete(id);T.me=m.me||T.me;for(const e of m.ev||[]){const k=e.k==='fx'?'fx:'+e.s:e.k;T.ev[k]=(T.ev[k]||0)+1;if(e.k==='chest')T.open.add(e.a)}}else{T.msgs[m.t]=(T.msgs[m.t]||0)+1;T.last[m.t]=m;if(m.t==='chests')for(const i of m.open)T.open.add(i)}return r(m)};
 const s=g.connection.send.bind(g.connection);g.connection.send=m=>{if(m.t==='queue'&&window.MODE)m.mode=window.MODE;if(m.t==='queue'&&window.CHAR){m.charId=window.CHAR[0];m.loadout=window.CHAR.slice(1)}if(m.t==='input')T.in=m;else T.sent=[...(T.sent||[]),m.t+(m.op||'')];return s(m)};
 const c=document.querySelector('canvas');let btn=0;const down=new Set();
 const mouse=(type,o={})=>c.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,clientX:400,clientY:225,screenX:400,screenY:225,buttons:btn,...o}));
 const press=(code,on)=>{if(on===down.has(code))return;on?down.add(code):down.delete(code);const key=code.replace('Key','').replace('Digit','').toLowerCase();(document.activeElement||document).dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,key:code==='Space'?' ':key,keyCode:code==='Space'?32:code.startsWith('Shift')?16:code.charCodeAt(code.length-1),bubbles:true}))};
 const button=(i,on)=>{const bit=[1,4,2][i];if(!!(btn&bit)===on)return;btn^=bit;mouse(on?'mousedown':'mouseup',{button:i})};
 let n=0,lx=0,lz=0,stuck=0,side=0,picked=0,avoid=new Map();
 T.run=()=>setInterval(()=>{const I=T.in,w=g.motor.world||g.view?.world;if(!I||!w)return;n++;const me=T.me;
  if(T.last.offer&&picked!==T.last.offer.offerId&&n%14===0){press('Digit1',true);picked=T.last.offer.offerId;T.picks=(T.picks||0)+1;setTimeout(()=>press('Digit1',false),700)}
  if(!me.alive){press('KeyW',false);button(0,false);return}
  const S=T.last.storm;let foe=null,fd=1e9,loot=null,ld=1e9;const my=T.ents.get(g.motor.you);
  for(const r of T.ents.values()){const d=Math.hypot(r[3]-I.x,r[5]-I.z);if(r[0]===g.motor.you)continue;if((r[1]===1&&r[8]>0||r[1]===0&&my&&r[11]!==my[11])&&r[13]!==10&&d<fd){fd=d;foe=r}if(r[1]===5&&d<ld){ld=d;loot=r}}
  const cost=w.chests.map?0:0;let ch=null,cd=1e9;for(const k of w.chests){if(T.open.has(k.id)||(avoid.get(k.id)||0)>n||(me.gold||0)<[25,60,140][k.type])continue;const d=Math.hypot(k.x-I.x,k.z-I.z);if(d<cd){cd=d;ch=k}}
  let camp=null,kd=1e9;for(const k of w.camps||[]){if((avoid.get(k)||0)>n)continue;const d=Math.hypot(k.x-I.x,k.z-I.z);if(d<kd){kd=d;camp=k}}if(kd<6&&fd>40)avoid.set(camp,n+2000);
  let goal=null,why='';const out=S&&Math.hypot(I.x-S.nx,I.z-S.nz)>S.nr*.85&&S.nr>0;
  if(fd<14){goal=[foe[3],foe[4],foe[5]];why='foe'}else if(out&&S.state==='shrink'){goal=[S.nx,I.y,S.nz];why='storm'}else if(ld<20){goal=[loot[3],loot[4],loot[5]];why='loot'}else if(ch&&cd<200){goal=[ch.x,ch.y,ch.z];why='chest'}else if(fd<(T.last.round?200:45)&&(foe[1]===1||T.last.round)){goal=[foe[3],foe[4],foe[5]];why='hunt'}else if(camp){goal=[camp.x,I.y,camp.z];why='camp'}else if(S){goal=[S.nx,I.y,S.nz];why='centre'}
  if(!goal)return;let d=Math.atan2(goal[0]-I.x,goal[2]-I.z)+(side>0?1.1:0)-I.yaw;d=Math.atan2(Math.sin(d),Math.cos(d))*57.3;if(side>0)side--;
  const dist=Math.hypot(goal[0]-I.x,goal[2]-I.z);const dp=((fd<14?Math.atan2(goal[1]+.8-I.y-1.7,dist):-.12)-I.pitch)*57.3;
  if(n%3===0)mouse('mousemove',{movementX:Math.max(-240,Math.min(240,d/.085*.6)),movementY:-Math.max(-80,Math.min(80,dp/.085*.5))});
  const use=(why==='chest'&&cd<2.6)||(why==='loot'&&ld<2);press('KeyE',use);press('KeyW',!(use||why==='foe'&&fd<2.2));
  button(0,fd<14);button(2,fd<14&&n%60<8);press(window.CHAR&&window.CHAR[0]==='blackjack'?'KeyF':'KeyR',fd<8&&n%120<10);press('ShiftLeft',why==='storm'&&n%90<8);press('Space',stuck>6);
  if(n%10===0){const moved=Math.hypot(I.x-lx,I.z-lz);lx=I.x;lz=I.z;if(moved<.6&&!use&&fd>3){if(++stuck>12){side=60;stuck=0;if(ch)avoid.set(ch.id,n+(T.tries=(T.tries||0)+1)%4===0?n+1500:0)}}else stuck=0}
  T.why=why;T.d=[fd,cd,ld].map(v=>Math.min(999,v|0));T.wet=I.y<0},60)});
await p.waitForTimeout(4000);await p.mouse.click(163,340);await p.waitForTimeout(6000);
if(+mode>0){await p.mouse.click(125,[0,120,161,202,246][+mode]);await p.waitForTimeout(1500)}
if(process.env.MODE)await p.evaluate(v=>{window.MODE=v},process.env.MODE);
if(process.env.CHAR){const d=await import(require('path').resolve(__dirname,'../../shared/data/index.js'));await p.evaluate(c=>{window.CHAR=c},[process.env.CHAR,...d.defaultLoadout(process.env.CHAR)])}await p.screenshot({path:out+'_menu.png'});await p.mouse.click(692,396);
await p.waitForFunction(()=>window.GameBridge.motor.ready&&window.T.in,null,{timeout:200000});await p.mouse.click(400,225);await p.waitForTimeout(500);await p.evaluate(()=>T.run());
const t0=Date.now();let ended=0;while(Date.now()-t0<+secs*1000){await p.waitForTimeout(+every*1000);const t=(Date.now()-t0)/1000|0;await p.screenshot({path:`${out}_${String(t).padStart(3,'0')}.png`});
 const s=await p.evaluate(()=>({why:T.why,sw:T.ev["fx:swing"],hit:T.ev.hit,d:T.d,hp:T.me.hp,gold:T.me.gold,lv:T.me.level,alive:T.me.alive,left:T.me.left,items:T.me.items?.length,kills:T.me.kills,x:T.in.x|0,z:T.in.z|0,picks:T.picks,round:T.last.round&&[T.last.round.n,T.last.round.phase,T.last.round.scoreYou,T.last.round.scoreFoe],res:T.last.result&&T.last.result.place}));console.log(t,JSON.stringify(s));
 if(s.res&&!ended){ended=1;await p.waitForTimeout(8000);await p.screenshot({path:out+'_result.png'});if(process.env.STOP)break}
 if(process.env.WATCH&&ended===1){ended=2;await p.screenshot({path:out+'_before_watch.png'});await p.mouse.click(+process.env.WATCH.split(',')[0],+process.env.WATCH.split(',')[1])}}
const T=await p.evaluate(()=>({ev:window.T.ev,msgs:window.T.msgs,sent:window.T.sent,result:window.T.last.result,err:window.T.last.error}));console.log(JSON.stringify(T));for(const [x,c] of logs)console.log(c+'x',x);await b.close()})();
