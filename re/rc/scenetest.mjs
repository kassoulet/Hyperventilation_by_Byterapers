// scenetest.mjs SNAPSHOT FILE CAMERA TICK... : web/js/port/scene3d.js (3DS loader, keyframer, camera, lights) against the recompile's memory; GEN=./js/hyper.trace.mjs as for enginetest.mjs.
// RATE = 3DS frames per tick of the scene (1, or 1.2 for hallu); MATS=1 lists the materials.
// stage test: scene3d.js built from the 3DS file against the recompile's memory at TICK
import fs from 'fs';import {core,R} from './core.mjs';
const W=new URL('../../web/',import.meta.url).pathname;
const {parse3DS}=await import(W+'js/s3ds.js'),{OriginalScene}=await import(W+'js/port/scene3d.js');
const [file,cam]=process.argv.slice(3),ticks=process.argv.slice(5).map(Number);
const dir=W+'assets/';const find=n=>{for(const d of ['','3ds/','scenes/','data/'])if(fs.existsSync(dir+d+n+'.3ds'))return dir+d+n+'.3ds';throw n;};
let sc;for(const n of ['morph','0room3','space2','piikit2','hallu','morph','morph2','meta1','dmoykk2','tvfin','ball2']){const b=fs.readFileSync(find(n));const s=parse3DS(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));if(n===file){sc=s;break;}}
const S=new OriginalScene(sc,n=>({name:n,faceMap:!!sc.materials[n]?.facemap}));
core.load(process.argv[2]);const u8=R.m8,dv=new DataView(u8.buffer,u8.byteOffset),F=a=>dv.getFloat32(a,true),I=a=>dv.getInt32(a,true);const Fs=(a,n)=>Array.from({length:n},(_,i)=>F(a+4*i));
const str=a=>{let s='';while(u8[a])s+=String.fromCharCode(u8[a++]);return s;};
let on=false,order=[],static_=false,cur=null;const names=()=>Object.keys(S.meshes);
const cmp=(what,got,want)=>{let bad=0,w=0,f='';for(let i=0;i<want.length;i++)if(got[i]!==want[i]&&!(got[i]===0&&want[i]===0)){bad++;if(!f)f=`[${i}] ${got[i]} / ${want[i]}`;w=Math.max(w,Math.abs(got[i]-want[i]));}return bad?` ${what}: ${bad}/${want.length} max ${w.toExponential(2)} ${f};`:'';};
const T={push(a,eax,edx,ebx){if(!on)return;if(a===0x440a4&&edx===0x21d6d0){const o=ebx-0x98,cam=I(0x21d730),s=I(o+0x8c);order.push(o);
  if(!cur){cur=s;const frame=I(s+0xe4),far=F(I(0x1498c4)+0xa8),c=S.camera(process.argv[4],frame);T.frame=frame;
   console.log('tick',core.ticks+7,'frame',frame,'far',far,'camera'+(cmp('view',c.view,Fs(cam+0x38,12))+cmp('fx,fy',[c.fx,c.fy],[F(cam+0xbc),F(cam+0xc0)])+cmp('pos',c.pos,Fs(cam+0x98,3))||' exact'));
   T.pose=[];T.ls=[];S.draw({camera:c,drawMesh(m,x,l,n){T.pose.push(n);T.ls.push(l);}},frame,frame>8*(process.env.STEP||1)?(process.env.RATE?Math.trunc((Math.ceil(frame/+process.env.RATE)-7)*process.env.RATE):frame-7):null);const L=[];for(let l=I(s+0x9c);l;l=I(l+0x98))L.push(l);const P=T.ls[0];
   console.log('ambient'+(cmp('',S.ambient,Fs(s+0xa4,3))||' exact'),'lights',L.length,P.length,L.map((l,i)=>P[i]?cmp(str(I(l+0x74))+' flags'+I(l+0xe4)+' pos',P[i].pos,Fs(l+0xa0,3))+cmp('col',[P[i].r,P[i].g,P[i].b],Fs(l+0xb8,3))+cmp('range',[P[i].outer,P[i].inner2,P[i].outer2,P[i].mult],[F(l+0xcc),F(l+0xd0),F(l+0xd4),F(l+0xe0)]):'').join('')||'exact');}
  const name=str(I(o+0x74)),n=S.meshes[name];if(!n){(T.miss??=new Set).add(name);return;}
  const L=[];for(let l=I(I(o+0x8c)+0x9c);l;l=I(l+0x98))L.push(l);const P=T.ls[order.length-1];let r=L.map((l,i)=>cmp(str(I(l+0x74))+' pos',P[i].pos,Fs(l+0xa0,3))+cmp('range',[P[i].outer,P[i].inner2,P[i].outer2],[F(l+0xcc),F(l+0xd0),F(l+0xd4)])).join('')+cmp('matrix',n.matrix,Fs(o+8,12));
  if(!static_){const m=n.mesh,M=I(o+0x164),nv=I(M),nf=I(M+4),va=I(M+0xc),fa=I(M+0x10),pos=[],nrm=[],fc=[],uv=[],pl=[],cop=[];
   for(let i=0;i<nv;i++){pos.push(...Fs(va+i*76+4,3));nrm.push(...Fs(va+i*76+0x40,3));}for(let i=0;i<nf;i++){const f=fa+i*56;for(let k=0;k<3;k++)fc.push((I(f+4+4*k)-va)/76);uv.push(...Fs(f+16,6));pl.push(...Fs(I(f+0x28),4));cop.push(u8[f+2]);}
   r+=cmp('pos',m.pos,pos)+cmp('nrm',m.nrm,nrm)+cmp('faces',m.faces,fc)+cmp('uv',m.uv,uv)+cmp('plane',m.plane,pl)+cmp('coplanar',m.coplanar,cop)+cmp('radius',[m.radius],[F(o+0x158)])+cmp('box',[...m.box].sort(),Fs(o+0x98,24).sort());
   r+=m.material.some((x,i)=>x.name!==(T.mat??={},T.mat[I(fa+i*56+0x30)]??=x.name))?' materials;':'';}
  if(r&&(T.bad=(T.bad|0)+1)<5)console.log(' ',name,r.slice(0,900));else if(!r)T.ok=(T.ok|0)+1;}
 else if(a===0x2ae88&&cur){console.log('meshes exact',T.ok,'of',order.length,'order',order.map(o=>str(I(o+0x74))).join()===T.pose.map(n=>n.name).join()?'same':'different '+T.pose.map(n=>n.name).slice(0,8)+' / '+order.slice(0,8).map(o=>str(I(o+0x74))));if(process.env.MATS)for(const [a,n] of Object.entries(T.mat)){const t=I(+a+0x24),e=I(+a+0x2c);console.log('  mat',n,'type',u8[+a+0x20].toString(16),'shade',u8[+a+0x21],'flags',I(+a+0x1c).toString(16),'tex',t.toString(16),'env',e.toString(16));}
  if(T.miss)console.log('no mesh',[...T.miss].join());T.miss=null;T.bad=0;T.ok=0;order=[];cur=null;static_=true;}}};
let i=0;while(i<ticks.length){if(core.ticks===ticks[i]-7){on=true;globalThis.TR=T;}core.step();if(core.ticks>=ticks[i]){on=false;globalThis.TR=undefined;i++;}}
