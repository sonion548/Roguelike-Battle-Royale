// Ground speed of each Run clip: the horizontal speed of foot vertices while they touch the ground.
// node tools/dev/gait.mjs   (from the repository root; p50 to p75 is the speed of a planted foot; copy it to Gait.cs)
import fs from 'fs'; import path from 'path';
const root='public/assets/models';
const T={5126:[Float32Array,4],5123:[Uint16Array,2],5121:[Uint8Array,1],5125:[Uint32Array,4],5122:[Int16Array,2],5120:[Int8Array,1]},N={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const NORM={5121:255,5123:65535,5122:32767,5120:127};
const mul=(a,b)=>{const o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o};
const trs=(t,q,s)=>{const [x,y,z,w]=q;return[(1-2*(y*y+z*z))*s[0],2*(x*y+z*w)*s[0],2*(x*z-y*w)*s[0],0,2*(x*y-z*w)*s[1],(1-2*(x*x+z*z))*s[1],2*(y*z+x*w)*s[1],0,2*(x*z+y*w)*s[2],2*(y*z-x*w)*s[2],(1-2*(x*x+y*y))*s[2],0,t[0],t[1],t[2],1]};
for(const d of ['characters','monsters','beasts'])for(const f of fs.readdirSync(`${root}/${d}`)){ if(/_lod/.test(f))continue;
 const b=fs.readFileSync(`${root}/${d}/${f}`),jl=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+jl)),bin=b.subarray(28+jl);
 const acc=i=>{const a=g.accessors[i],v=g.bufferViews[a.bufferView],[A,sz]=T[a.componentType],n=N[a.type],st=v.byteStride||n*sz,o=[];let base=(v.byteOffset||0)+(a.byteOffset||0);const dv=new DataView(bin.buffer,bin.byteOffset);const rd={5126:'getFloat32',5123:'getUint16',5121:'getUint8',5125:'getUint32',5122:'getInt16',5120:'getInt8'}[a.componentType];for(let k=0;k<a.count;k++){const r=[];for(let j=0;j<n;j++){let x=dv[rd](base+k*st+j*sz,true);if(a.normalized)x=Math.max(-1,x/NORM[a.componentType]);r.push(x)}o.push(r)}return o};
 const an=g.animations.find(a=>a.name==='Run'); if(!an){console.log(f,'no Run',g.animations.map(a=>a.name));continue}
 const ch=an.channels.map(c=>{const s=an.samplers[c.sampler];return{n:c.target.node,p:c.target.path,t:acc(s.input).map(x=>x[0]),v:acc(s.output),step:s.interpolation==='STEP'}});
 const dur=Math.max(...ch.map(c=>c.t.at(-1)));
 const mi=g.nodes.findIndex(n=>n.mesh!=null&&n.skin!=null),sk=g.skins[g.nodes[mi].skin],ibm=acc(sk.inverseBindMatrices);
 const V=[];for(const p of g.meshes[g.nodes[mi].mesh].primitives){const P=acc(p.attributes.POSITION),J=acc(p.attributes.JOINTS_0),W=acc(p.attributes.WEIGHTS_0);P.forEach((v,i)=>V.push([v,J[i],W[i]]))}
 const par={};g.nodes.forEach((n,i)=>n.children?.forEach(c=>par[c]=i));
 const pose=t=>{const L=g.nodes.map(n=>({t:n.translation||[0,0,0],q:n.rotation||[0,0,0,1],s:n.scale||[1,1,1],m:n.matrix}));
  for(const c of ch){let i=c.t.findIndex(x=>x>t);let v;if(i<0)v=c.v.at(-1);else if(i==0)v=c.v[0];else{const u=c.step?0:(t-c.t[i-1])/(c.t[i]-c.t[i-1]),a=c.v[i-1];let z=c.v[i];if(c.p==='rotation'){const dt=a.reduce((s,x,k)=>s+x*z[k],0);if(dt<0)z=z.map(x=>-x)}v=a.map((x,k)=>x+(z[k]-x)*u);if(c.p==='rotation'){const l=Math.hypot(...v);v=v.map(x=>x/l)}}
   L[c.n][{translation:'t',rotation:'q',scale:'s'}[c.p]]=v}
  const M=[];const w=i=>M[i]||(M[i]=par[i]!=null?mul(w(par[i]),L[i].m||trs(L[i].t,L[i].q,L[i].s)):(L[i].m||trs(L[i].t,L[i].q,L[i].s)));
  const jm=sk.joints.map((j,k)=>mul(w(j),ibm[k]));
  return V.map(([v,J,W])=>{const o=[0,0,0];for(let k=0;k<4;k++){if(!W[k])continue;const m=jm[J[k]];for(let r=0;r<3;r++)o[r]+=W[k]*(m[r]*v[0]+m[4+r]*v[1]+m[8+r]*v[2]+m[12+r])}return o})};
 const n=48,h=dur/n,fr=[];for(let i=0;i<=n;i++)fr.push(pose(i*h));
 const sp=[];let low=9;for(const q of fr)for(const v of q)low=Math.min(low,v[1]);
 for(let i=0;i<n;i++)for(let k=0;k<V.length;k++){const a=fr[i][k],c=fr[i+1][k];if(a[1]<.05&&c[1]<.05&&a[1]>-.06&&Math.abs(c[1]-a[1])/h<0.5)sp.push(-(c[2]-a[2])/h)}
 sp.sort((x,y)=>x-y);const q=p=>sp[Math.floor(p*(sp.length-1))]?.toFixed(2);
 console.log(f.padEnd(15),'dur',dur.toFixed(2),'low',low.toFixed(2),'n',sp.length,'p10',q(.1),'p25',q(.25),'p50',q(.5),'p75',q(.75),'p90',q(.9));
}
