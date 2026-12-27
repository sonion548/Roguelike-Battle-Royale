// The real browser motor against the real match over a simulated connection (delay, jitter, stalls), time in ms.
const R='../';
export const {DT,LIFE,BTN}=await import(R+'shared/constants.js');
export const {generateWorld}=await import(R+'shared/worldgen.js');
export const {CONTROL,MOTOR}=await import(R+'public/shell/layouts.js');
const {Motor}=await import(R+'public/shell/motor.js');
const {Match}=await import(R+'server/game/match.js');
export const combat=await import(R+'server/game/combat.js');
const pl=await import(R+'server/game/players.js');
export function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const M1={moveHuman:pl.moveHuman};
const worlds=new Map();
export function make({mode='solo',seed=31,char='kestrel',delay=40,jitter=5,stall=0,fps=60,fpsJ=0.1,rs=1,mastery=false,loadout=[],foe='warden'}){
 const r=rng(rs*7717+3);const {MODES}={MODES:null};
 const n=mode==='solo'?50:2;let c;
 const down=[],up=[];let dl=0,ul=0,now=0,stU=0,stD=0;
 const lat=()=>delay+r()*jitter+(r()<stall?200+r()*200:0);
 const players=Array.from({length:n},(_,i)=>({id:i+1,name:'P'+i,human:i<1,charId:i?foe:char,loadout:i?[]:loadout,mastery,team:i}));
 const m=new Match({id:'t',mode,seed,players,send:(pid,msg)=>{const t=dl=Math.max(dl,now+lat());if(msg.t==='snap'||msg.t==='move'||msg.t==='match')down.push([t,msg.t==='snap'?{me:msg.me&&{...msg.me},ents:msg.ents.slice()}:{...msg},msg.t])},onPlayerDone(){},onEnd(){}});
 const out=new Float64Array(MOTOR.SIZE),ctl=new Float64Array(CONTROL.SIZE);ctl[CONTROL.ACTIVE]=1;ctl[CONTROL.AZ]=10;
 const S={m,out,ctl,r,moves:[],tick:null,cheat:null,frame:null,now:()=>now,rej:[]};
 const motor=S.motor=new Motor(msg=>{let q=msg;if(S.cheat&&(q=S.cheat(msg))===null)return;const t=ul=Math.max(ul,now+lat());up.push([t,{...q}])});
 m.start();const p=S.p=m.byPid.get(1);
 let nextTick=50+r()*50,nextFrame=0;
 // log corrections
 const sm=m.sendMove.bind(m);S.expect=0;
 m.sendMove=(q,kind,...a)=>{if(q===p&&kind==='teleport')S.lastTp=[m.time,a[0],a[1],a[2]];return sm(q,kind,...a)};
 S.run=(ms)=>{const end=now+ms;while(now<end&&!m.over){now=Math.min(nextTick,nextFrame,down.length?down[0][0]:1e18);
   while(down.length&&down[0][0]<=now){const [,g,t]=down.shift();if(t==='match'){const k=g.map+g.seed;if(!worlds.has(k))worlds.set(k,generateWorld(g.map,g.seed));motor.begin(worlds.get(k),g.you)}else if(t==='move'){motor.onMove(g)}else motor.onSnapshot(g)}
   if(now>=nextFrame){const f=1000/fps*(1+(r()-.5)*2*fpsJ);const dt=S.lf||1/fps;S.frame&&S.frame(dt);motor.step(dt,ctl,out);ctl[CONTROL.JUMP_EDGE]=0;S.lf=f/1000;nextFrame=now+f}
   while(up.length&&up[0][0]<=now)m.handle(1,up.shift()[1]);
   if(now>=nextTick){const b=p.rejects,x=p.x,z=p.z,y=p.y;const ix=p.input.x,iy=p.input.y,iz=p.input.z;S.tick&&S.tick();m.tick();if(p.rejects>b)S.rej.push({t:m.time,d:Math.hypot(ix-p.x,iz-p.z),dy:iy-p.y});nextTick+=50}
 }};
 return S}
export function quiet(S){const {m,p}=S;for(const q of m.players)if(!q.human){q.brain={think(){q.input.mx=q.input.mz=q.input.btn=0}};q.dropping=false;q.dead=false;q.maxHp=1e9;q.hp=1e9}
 m.monsters.length=0;m.camps.length=0;m.storm.r=5000;m.storm.t=1e9;}
// land and be alone
export function land(S){const {m,p}=S;S.run(300);quiet(S);const base=S.tick;S.run(100);
 if(m.mode.br){S.ctl[CONTROL.MX]=.3;let k=0;while(p.dropping&&k++<200)S.run(100)}else{m.phase='fight';m.locked=false;m.phaseT=1e9;for(const q of m.players){q.offer=null;q.offerQueue=[]}m.setLocked}
 for(const q of m.players)if(q!==p){q.x=q.y=0;q.z=-230;q.x=230}
 S.ctl[CONTROL.MX]=0;S.run(1000);S.rej.length=0;p.rejects=0}
// a human walker: heads somewhere, turns often, jumps, attacks; steers off when stuck
export function walker(S,{jump=.15,hold=.1,turn=1,atk=0}={}){const {ctl,r,out,p}=S;let a=r()*6.28,t=0,jt=0,lx=0,lz=0,st=0,at=0;
 return dt=>{t-=dt;jt-=dt;st+=dt;at-=dt;if(t<=0){t=(.15+r()*2.2)/turn;const k=r();if(k<.12){ctl[0]=ctl[1]=0}else{a+=k<.3?Math.PI*(r()<.5?.5:-.5):k<.4?Math.PI:(r()-.5)*1.4;ctl[0]=Math.sin(a);ctl[1]=Math.cos(a)}}
 if(st>1){st=0;if(Math.hypot(out[0]-lx,out[2]-lz)<1.5){a+=2+r()*2;ctl[0]=Math.sin(a);ctl[1]=Math.cos(a)}lx=out[0];lz=out[2]; if(Math.hypot(lx,lz)>190){a=Math.atan2(-lx,-lz);ctl[0]=Math.sin(a);ctl[1]=Math.cos(a)}}
 ctl[CONTROL.JUMP]=jt>0?1:0;if(jt<=0&&r()<dt*(jump+hold)){jt=r()<hold/(jump+hold)?1.5+r()*3:.1;ctl[CONTROL.JUMP_EDGE]=1;ctl[CONTROL.JUMP]=1}
 ctl[CONTROL.YAW]=a;}}
