// enginetest.mjs SNAPSHOT TICK... : web/js/port/geometry.js + raster3d.js against the recompile, stage by stage (snapshot from mksnap.py; ticks ascending, multiples of 7).
// Needs the trace build, whose function entries call globalThis.TR: GEN=./js/hyper.trace.mjs node enginetest.mjs ... ; DBG=1 lists differing pixels per texture.
// stage test: static meshes, object/camera matrices and lights read from the recompile's memory -> geometry.js + raster3d.js; compared: face list with vertices, picture, depth
import {core,R} from './core.mjs';
import {Raster3D,hazeTable} from '../../web/js/port/raster3d.js';
import {Engine3D} from '../../web/js/port/geometry.js';
const ticks=process.argv.slice(3).map(Number);
core.load(process.argv[2]);const u8=R.m8,dv=new DataView(u8.buffer,u8.byteOffset),F=a=>dv.getFloat32(a,true),I=a=>dv.getInt32(a,true);
const Fs=(a,n)=>Float32Array.from({length:n},(_,i)=>F(a+4*i));
let ras=null,eng=null,on=false,texs=new Map(),fb0,want=[],meshes=new Map(),objs=0;
const texture=t=>{if(!t||t<0||t>0x3000000)return null;if(texs.has(t))return texs.get(t);const d=I(t+8)+I(t+0x1c),p=I(t+0xc);if(d<0||d+65536>u8.length||p<0||p+1024>u8.length)return null;const o={uMask:u8[t+0x18],vMask:u8[t+0x19],w:F(t+0x20),h:F(t+0x24)};
 if(I(t+0x28))o.rgb=Uint32Array.from({length:65536},(_,i)=>d+i*4+4<u8.length?I(d+i*4)&0xffffff:0);else{o.pal=new Uint32Array(256);for(let i=0;i<256;i++)o.pal[i]=I(p+i*4)&0xffffff;o.data=u8.slice(d,d+65536);}texs.set(t,o);return o;};
const mats=new Map(),material=m=>{if(!mats.has(m))mats.set(m,{type:u8[m+0x20],shade:(u8[m+0x21]|u8[0x1498d4])&u8[0x106a78],twoSided:!!(I(m+0x1c)&0x20),tex:texture(I(m+0x24)),env:texture(I(m+0x2c)),a:m});return mats.get(m);};
const readMesh=o=>{const M=I(o+0x164),nv=I(M),nf=I(M+4),va=I(M+0xc),fa=I(M+0x10),q={nv,nf,pos:new Float32Array(nv*3),nrm:new Float32Array(nv*3),faces:new Int32Array(nf*3),uv:new Float32Array(nf*6),plane:new Float32Array(nf*4),coplanar:new Uint8Array(nf),material:[],box:Fs(o+0x98,24),radius:F(o+0x158),va,fa};
 for(let i=0;i<nv;i++)for(let k=0;k<3;k++){q.pos[i*3+k]=F(va+i*0x4c+4+4*k);q.nrm[i*3+k]=F(va+i*0x4c+0x40+4*k);}
 for(let i=0;i<nf;i++){const f=fa+i*0x38;for(let k=0;k<3;k++)q.faces[i*3+k]=(I(f+4+4*k)-va)/0x4c;q.uv.set(Fs(f+0x10,6),i*6);q.plane.set(Fs(I(f+0x28),4),i*4);q.coplanar[i]=u8[f+2];q.material.push(material(I(f+0x30)));}return q;};
const T={push(a,eax,edx,ebx){if(!on)return;
 if(a===0x440a4&&edx===0x21d6d0){const o=ebx-0x98,cam=I(0x21d730),sc=I(o+0x8c);
  if(!eng){ras=new Raster3D(320,200);eng=new Engine3D(ras,{scale:F(0x149990),aspect:F(0x149998),cx:F(0x14999c),cy:F(0x1499a0),depthScale:F(0x149968),bucketScale:F(0x14996c)});console.log('lens',JSON.stringify(eng.lens),'state0',u8[0x149a00],'xor',u8[0x14994c],'mode',I(I(0x10eb64)+0x3c),'near/far',F(I(0x1498c4)+0xa4),F(I(0x1498c4)+0xa8),'cam?',I(0x1498c4)===cam);}
  if(!eng.on){eng.lens={scale:F(0x149990),aspect:F(0x149998),cx:F(0x14999c),cy:F(0x1499a0),depthScale:F(0x149968),bucketScale:F(0x14996c)};ras.clear();ras.haze=process.env.HAZE?hazeTable(...process.env.HAZE.split(',').map(Number)):null;fb0=I(0x21bb9c);for(let i=0;i<64000;i++)ras.fb[i]=I(fb0+i*4)&0xffffff;eng.on=true;const c=I(0x1498c4);eng.begin({view:Fs(cam+0x38,12),fx:F(cam+0xbc),fy:F(cam+0xc0),near:F(c+0xa4),far:F(c+0xa8),pos:[...Fs(cam+0x98,3)]},[...Fs(sc+0xa4,3)],u8[0x1499e8]?F(0x1499ec):0);T.info=`ambient ${Fs(sc+0xa4,3)} fog ${u8[0x1499e8]} ${F(0x1499ec)*F(c+0xa8)} depth ${F(0x149968)*F(c+0xa8)} bucket ${F(0x14996c)*F(c+0xa8)} far ${F(c+0xa8)} near ${F(c+0xa4)} mode ${I(I(0x10eb64)+0x3c)} scene ${sc.toString(16)}`;}
  if(!meshes.has(o))meshes.set(o,readMesh(o));
  const L=[];for(let l=I(sc+0x9c);l;l=I(l+0x98))L.push({pos:[...Fs(l+0xa0,3)],r:F(l+0xb8),g:F(l+0xbc),b:F(l+0xc0),outer:F(l+0xcc),inner2:F(l+0xd0),outer2:F(l+0xd4),mult:F(l+0xe0)});
  eng.drawMesh(meshes.get(o),Fs(o+8,12),L);objs++;}
 else if(a===0x29b60&&eng){const f=edx,w=[];for(let k=0;k<3;k++){const v=I(f+4+4*k);w.push([F(v+0x10),F(v+0x14),F(v+0x18),F(v+0x1c),F(v+0x20),F(v+0x24),F(v+0x30),F(v+0x34),F(v+0x38),F(v+0x3c),(u8[f+1]&7)===4?F(v+0x28):F(f+0x10+8*k),(u8[f+1]&7)===4?F(v+0x2c):F(f+0x14+8*k)]);}want.push({w,back:u8[f]&1,type:u8[f+1]});}
 else if(a===0x2ae20&&eng){let k=0,bad=0,first=null;const {P,pv,puv}=eng;const ord=[];for(let d=0;d<5000;d++)for(let i=eng.bucket[d];i>=0;i=eng.next[i])ord.push(i);
  for(const i of ord){const w=want[k];if(!w)break;const fields=['x','y','z','sx','sy','iz','r','g','b','depth'];let ok=w.back===eng.pback[i],why='';
   for(let c=0;c<3;c++){const v=pv[i*3+c];fields.forEach((n,q)=>{if(P[n][v]!==w.w[c][q]){ok=false;why+=` ${c}.${n} ${P[n][v]}/${w.w[c][q]}`;}});for(let q=0;q<2;q++)if(puv[i*6+c*2+q]!==w.w[c][10+q]){ok=false;why+=` ${c}.uv${q} ${puv[i*6+c*2+q]}/${w.w[c][10+q]}`;}}
   if(!ok){bad++;first??=`#${k} type ${w.type.toString(16)}${why.slice(0,500)}`;}k++;}
  const t0=performance.now();eng.finish();const ms=performance.now()-t0;let px=0,dz=0;const z=I(0x1498e8);for(let i=0;i<64000;i++){if((I(fb0+i*4)^ras.fb[i])&0xffffff)px++;if(dv.getUint16(z+i*2,true)!==ras.zb[i])dz++;}
  const ty={};for(const w of want){const k=w.type.toString(16);ty[k]=(ty[k]|0)+1;}console.log(T.info,JSON.stringify(ty));console.log(`tick ${core.ticks}: meshes ${objs}, polygons ${ord.length} (original ${want.length}), differing ${bad}; pixels differing ${px}, depth ${dz}, raster ${ms.toFixed(1)} ms${first?'\n  first '+first:''}`);if(px&&process.env.DBG){const own=new Int32Array(64000).fill(-1);const tr=ras.triangle.bind(ras);const t2=new Map();ras.clear();for(const i of ord){const before=ras.zb.slice();ras.triangle(P,pv[i*3],pv[i*3+1],pv[i*3+2],puv,i*6,eng.pback[i],eng.ptex[i],eng.plit[i]!==0,eng.penv[i]);for(let q=0;q<64000;q++)if(before[q]!==ras.zb[q])own[q]=i;}
   const by=new Map();for(let q=0;q<64000;q++){const t=own[q]<0?null:eng.ptex[own[q]];const e=by.get(t)||[0,0,''];e[1]++;if((I(fb0+q*4)^ras.fb[q])&0xffffff){e[0]++;if(e[2].length<150)e[2]+=` ${q%320},${q/320|0}:${ras.fb[q].toString(16)}/${(I(fb0+q*4)&0xffffff).toString(16)}`;}by.set(t,e);}
   for(const [t,e] of by){const a=[...texs].find(x=>x[1]===t);console.log('  tex',a?a[0].toString(16)+(t.rgb?' rgb':' pal')+` ${t.uMask} ${t.vMask}`+' flag28 '+I(a[0]+0x28)+' '+I(a[0]+0x18).toString(16):null,'bad',e[0],'of',e[1],e[2]);}}
  eng.on=false;want=[];objs=0;}}};
let i=0;while(i<ticks.length){if(core.ticks===ticks[i]-7){on=true;globalThis.TR=T;}core.step();if(core.ticks>=ticks[i]){on=false;globalThis.TR=undefined;i++;}}
