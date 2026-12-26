// Screenshots, frame rate and page errors of one page. node tools/dev/shot.cjs <url path> <out prefix> [seconds,...] : screenshots at the given times after loading
const {chromium}=require('playwright');
const [,,path,out,times='4',w='1600',h='900']=process.argv;
(async()=>{
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage({viewport:{width:+w,height:+h}});const logs=[];
p.on('pageerror',e=>logs.push('PAGEERR '+e.message));p.on('console',m=>{const x=m.text();if(!/memorysetup|GL_|EXT_|OPENGL|Module\]|UnityCache|UnityMemory|GLES|Renderer:|Vendor|Version:|engine version|WebGL 2|player data|^\s*$/.test(x))logs.push(m.type()+': '+x.slice(0,500))});
p.on('requestfailed',r=>logs.push('REQFAIL '+r.url()));
await p.goto('http://127.0.0.1:'+(process.env.PORT||3100)+path);const t=Date.now();
try{await p.waitForFunction(()=>document.querySelector('#cover').classList.contains('done')||document.querySelector('#cover').classList.contains('failed'),null,{timeout:180000});console.log('ready after',Date.now()-t)}catch(e){console.log('timeout')}
let last=0;for(const s of times.split(',')){await p.waitForTimeout((+s-last)*1000);last=+s;await p.screenshot({path:`${out}_${s}.png`})}
const fps=await p.evaluate(()=>new Promise(r=>{let n=0,t=performance.now();const f=()=>{n++;performance.now()-t>3000?r(n/3):requestAnimationFrame(f)};f()}));
console.log('fps',fps.toFixed(1));console.log([...new Set(logs)].slice(0,40).join('\n'));await b.close()})();
