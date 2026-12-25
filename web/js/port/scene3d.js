// scene3d.js - the original's 3DS scene as its loader builds it (0x2cbd3-0x2deb0, 0x380c8-0x38fc0) and its keyframer (0x38fc0 positions, 0x39880 rotations, 0x39430/0x39658 scalars):
// meshes for geometry.js, cameras and lights at a frame number. Axes are (x, z, y) of the file. Rounding as the original's x87 (fp.js); sin, cos and atan2 are not rounded there.
import {add,sub,mul,div,sqrt} from './fp.js';
import {chop} from './clock.js';
import {matMul,invSqrtFast} from './geometry.js';
const swap=([x,y,z])=>[x,z,y];
const dot3=(a,x,b,y,c,z)=>add(add(mul(a,x),mul(b,y)),mul(c,z));
const dot4=(a,b)=>add(dot3(a[0],b[0],a[1],b[1],a[2],b[2]),mul(a[3],b[3]));
// ---------------------------------------------------------------- keys
// ease in/out of a segment (0x390d9): from = ease-from of the key before, to = ease-to of the key after
function ease(t,from,to){
  const s=add(from,to);if(s===0)return t;
  if(s>1){const k=div(1,s);from=mul(from,k);to=mul(to,k);}
  const k=div(1,sub(sub(2,from),to));
  if(t<from)return mul(mul(div(k,from),t),t);
  if(sub(1,to)>t)return mul(sub(mul(t,2),from),k);
  const u=sub(1,t);return sub(1,mul(mul(div(k,to),u),u));
}
// segment and eased position in it: {k} = a key is hit without interpolation, {a,b,t} otherwise
function segment(keys,frame){
  const n=keys.length,last=keys[n-1];if(frame===0||n===1)return {k:keys[0]};
  if(frame>last.f){if(!keys.wrap)return {k:last};frame%=last.f+1;}
  let i=0;while(i<n-2&&frame>keys[i+1].f)i++;
  const a=keys[i],b=keys[i+1];return {a,b,t:ease(div(frame-a.f,b.f-a.f),a.eo,b.ei)};
}
// TCB tangents of every key (0x383c8 vectors, 0x388dc scalars): in = +0x0c, out = +0x18. The scalar version looks for the last key at the length of the camera's *position* track
// (0x38a6b), so a shorter roll track takes its last tangent as if one more key of value 0 followed (the unused memory after the array).
function tangents(keys,length=keys.length){
  const n=keys.length,dim=keys[0].v.length,loop=(keys.flags&3)===3,end=length-1;if(n<2)return;
  const tangent=(i,out)=>{
    const k=keys[i],tense=sub(1,k.t),R=[];
    for(let d=0;d<dim;d++){
      const v=j=>j<n?keys[j].v[d]:0;
      if(n===2&&(i===0||i===end)){R[d]=mul(sub(v(1),v(0)),tense);continue;}
      if(!loop&&(i===0||i===end)){const step=i===0?sub(v(1),v(0)):sub(v(i),v(i-1)),near=i===0?tangent(1,0)[d]:tangent(i-1,1)[d];
        R[d]=mul(sub(mul(step,1.5),mul(near,0.5)),tense);continue;}
      const prev=i===0?n-2:i-1,next=i===end?1:i+1,A=mul(sub(v(i),v(prev)),add(k.b,1)),B=mul(sub(v(next),v(i)),sub(1,k.b));
      R[d]=mul(add(mul(sub(B,A),add(mul(out?-0.5:0.5,k.c),0.5)),A),tense);
    }
    return R;
  };
  for(let i=0;i<n;i++){keys[i].tin=tangent(i,0);keys[i].tout=tangent(i,1);}
}
function hermite(a,b,t){                                                    // 0x2ffa4
  const t2=mul(t,t),t3=mul(t,t2),three=mul(t2,3),h1=add(sub(mul(t3,2),three),1),h3=add(t,sub(t3,mul(t2,2))),h2=add(three,mul(t3,-2)),h4=sub(t3,t2);
  return a.v.map((_,d)=>add(add(add(mul(h1,a.v[d]),mul(h3,a.tout[d])),mul(h2,b.v[d])),mul(h4,b.tin[d])));
}
export function evalTrack(keys,frame){const s=segment(keys,frame);return s.k?s.k.v:hermite(s.a,s.b,s.t);}
// ---------------------------------------------------------------- rotations: quaternions (w,x,y,z)
const HALF_PI=Math.PI/2;
const acos=x=>{const s=sub(1,mul(x,x));return s===0?(x>0?0:Math.PI):chop(HALF_PI-Math.atan2(x,sqrt(s)));};   // 0x48e24
function slerp(a,b,t){                                                      // 0x3071c
  const d=dot4(a,b);let wa=sub(1,t),wb=t;
  if(sub(1,Math.abs(d))>=1e-7){const th=acos(d),inv=chop(1/Math.sin(th)),part=mul(th,t);wa=chop(Math.sin(sub(th,part))*inv);wb=chop(Math.sin(part)*inv);}
  return a.map((_,i)=>add(mul(wa,a[i]),mul(wb,b[i])));
}
const quatMul=(a,b)=>[                                                      // 0x30474
  sub(sub(sub(mul(a[0],b[0]),mul(a[1],b[1])),mul(a[2],b[2])),mul(a[3],b[3])),sub(add(add(mul(a[0],b[1]),mul(a[1],b[0])),mul(a[2],b[3])),mul(a[3],b[2])),
  sub(add(add(mul(a[0],b[2]),mul(a[2],b[0])),mul(a[3],b[1])),mul(a[1],b[3])),sub(add(add(mul(a[0],b[3]),mul(a[3],b[0])),mul(a[1],b[2])),mul(a[2],b[1]))];
// absolute quaternions and the two control quaternions of every key (0x38274, 0x38dd4)
function rotationKeys(keys){
  const n=keys.length,loop=n>2&&(keys.flags&3)===3;
  keys.forEach((k,i)=>{const [angle,x,y,z]=k.v,s=Math.sin(angle/2),q=[chop(Math.cos(angle/2)),chop(x*s),chop(z*s),chop(y*s)];k.q=i?quatMul(q,keys[i-1].q):q;});
  const control=(i,sign)=>{
    const k=keys[i];
    if(!loop&&(i===0||i===n-1))return slerp(k.q,keys[i===0?1:i-1].q,chop(mul(add(mul(k.c,k.b),1),sub(1,k.t))*(1/3)));
    const prev=keys[i===0?n-2:i-1],next=keys[i===n-1?1:i+1],w=chop(-add(k.b,1)*(1/3));
    return slerp(k.q,slerp(slerp(k.q,prev.q,w),slerp(k.q,next.q,w),add(mul(k.c,0.5*sign),0.5)),mul(sub(k.t,1),sign));
  };
  if(n>1)keys.forEach((k,i)=>{k.qin=control(i,1);k.qout=control(i,-1);});
}
function evalRotation(keys,frame){                                          // 0x39880: de Casteljau with slerps
  const s=segment(keys,frame);if(s.k)return s.k.q;
  const {a,b,t}=s,A=slerp(a.q,a.qout,t),B=slerp(a.qout,b.qin,t),C=slerp(b.qin,b.q,t);return slerp(slerp(A,B,t),slerp(B,C,t),t);
}
function quatMatrix([w,x,y,z],m){                                           // 0x305e4
  const p=(a,b)=>mul(mul(a,2),b);
  m[0]=sub(sub(1,p(y,y)),p(z,z));m[1]=sub(p(x,y),p(w,z));m[2]=add(p(x,z),p(w,y));m[3]=add(p(x,y),p(w,z));m[4]=sub(sub(1,p(x,x)),p(z,z));m[5]=sub(p(y,z),p(w,x));
  m[6]=sub(p(x,z),p(w,y));m[7]=add(p(y,z),p(w,x));m[8]=sub(sub(1,p(x,x)),p(y,y));
}
// ---------------------------------------------------------------- meshes
const normalise=v=>{const l=sqrt(dot3(v[1],v[1],v[0],v[0],v[2],v[2]));if(l===0)return v;const k=div(1,l);return v.map(c=>mul(c,k));};
function wrapUV(uv,o){                                                      // 0x32c40: a face whose coordinates span more than 1.2 has its zeros moved by the rounded-up span
  const lo=Math.min(uv[o],uv[o+2],uv[o+4]),hi=Math.max(uv[o],uv[o+2],uv[o+4]),span=sub(hi,lo);if(!(span>1.2))return;
  const k=Math.ceil(span);for(let c=0;c<6;c+=2)if(Math.abs(uv[o+c])<=0.001)uv[o+c]=add(uv[o+c],k);
}
// 0x32e00: faces that show the previous picture take the absolute coordinates, and only the fraction of those above the limit
const screenUV=(uv,o)=>{for(let c=o;c<o+6;c++){const a=Math.abs(uv[c]);uv[c]=a>1.01?a-Math.floor(a):a;}};
// 0x32e80: 'face map' materials put one picture on a quad; the corners follow from the face's parity and edge flags, both taken at its new position in the list
const quadCorners=(i,edges)=>!(i&1)?[1,0,0,0,0,1]:edges===3?[1,0,0,1,1,1]:[1,1,1,0,0,1];
function buildMesh(obj,materialOf){                                         // 0x2d261
  const x=obj.xform||[1,0,0,0,1,0,0,0,1,0,0,0],rows=[...normalise(swap([x[0],x[1],x[2]])),...normalise(swap([x[6],x[7],x[8]])),...normalise(swap([x[3],x[4],x[5]]))],origin=swap([x[9],x[10],x[11]]);
  const nv=obj.verts.length/3,nf=obj.faces.length/3,pos=new Float32Array(nv*3),nrm=new Float32Array(nv*3),count=new Int32Array(nv);
  for(let i=0;i<nv;i++){const d=swap([obj.verts[i*3],obj.verts[i*3+1],obj.verts[i*3+2]]).map((c,k)=>sub(c,origin[k]));for(let r=0;r<3;r++)pos[i*3+r]=dot3(rows[r*3+1],d[1],rows[r*3],d[0],rows[r*3+2],d[2]);}
  const edge=(a,b)=>[sub(pos[b*3],pos[a*3]),sub(pos[b*3+1],pos[a*3+1]),sub(pos[b*3+2],pos[a*3+2])];
  const cross=(e,f)=>[-sub(mul(e[1],f[2]),mul(e[2],f[1])),-sub(mul(e[2],f[0]),mul(e[0],f[2])),-sub(mul(e[0],f[1]),mul(e[1],f[0]))];
  const F=obj.faces,offset=(n,a)=>dot3(n[1],pos[a*3+1],n[0],pos[a*3],n[2],pos[a*3+2]);
  const flat=[];for(let i=0;i<nf;i++){const a=F[i*3],b=F[i*3+1],c=F[i*3+2],n=cross(edge(a,b),edge(b,c)),l=sqrt(dot3(n[0],n[0],n[1],n[1],n[2],n[2])),u=n.map(v=>div(v,l));flat.push([...u,offset(u,a)]);}
  // faces are reordered into runs of coplanar ones that share one plane
  const mesh={nv,nf,pos,nrm,faces:new Int32Array(nf*3),uv:new Float32Array(nf*6),plane:new Float32Array(nf*4),coplanar:new Uint8Array(nf),rest:[0,1,2].flatMap(r=>[rows[r],rows[3+r],rows[6+r]]),material:[],source:new Int32Array(nf)},used=new Uint8Array(nf);
  let out=0;
  const put=i=>{used[i]=1;for(let k=0;k<3;k++){const v=F[i*3+k];mesh.faces[out*3+k]=v;mesh.uv[out*6+k*2]=obj.uv?obj.uv[v*2]:0;mesh.uv[out*6+k*2+1]=obj.uv?-obj.uv[v*2+1]:0;}
    const mat=materialOf(obj.faceMatFull[i]);mesh.material.push(mat);if(mat.screen)screenUV(mesh.uv,out*6);else{wrapUV(mesh.uv,out*6);wrapUV(mesh.uv,out*6+1);}
    if(mat.faceMap)mesh.uv.set(quadCorners(out,obj.fflags[out]&7),out*6);mesh.source[out]=i;out++;};
  for(let first=0;first<nf;first++){
    if(used[first])continue;const start=out,p=flat[first];put(first);
    for(let i=0,extra=0;i<nf&&out<nf&&extra<255;i++){if(used[i])continue;const q=flat[i];if(Math.abs(q[0]-p[0])>0.0101||Math.abs(q[1]-p[1])>0.0101||Math.abs(q[2]-p[2])>0.0101)continue;   // one difference alone is already over the limit below
      const e=[0,1,2,3].map(k=>sub(q[k],p[k]));
      if(!(add(mul(e[3],e[3]),dot3(e[0],e[0],e[1],e[1],e[2],e[2]))>chop(1e-4))){put(i);extra++;}}
    for(let i=start;i<out;i++)mesh.coplanar[i]=out-1-i;
    const [a,b,c]=mesh.faces.subarray(start*3),n=cross(edge(a,b),edge(b,c)),k=div(1,sqrt(dot3(n[0],n[0],n[1],n[1],n[2],n[2]))),u=n.map(v=>mul(v,k)),d=offset(u,a);
    for(let i=start;i<out;i++)mesh.plane.set([...u,d],i*4);
  }
  // vertex normal = sum of the plane normals / number of faces, not normalised again (0x2ddb2)
  for(let i=0;i<nf*3;i++){const v=mesh.faces[i],f=(i/3|0)*4;for(let k=0;k<3;k++)nrm[v*3+k]=add(mesh.plane[f+k],nrm[v*3+k]);count[v]++;}
  for(let v=0;v<nv;v++)for(let k=0;k<3;k++)nrm[v*3+k]=div(nrm[v*3+k],count[v]);
  return mesh;
}
function setPivot(mesh,pivot){                                              // 0x2e6d8, then the box and radius (0x4611c); the planes keep the old offset
  const p=swap(pivot),lo=[1e6,1e6,1e6],hi=[-1e6,-1e6,-1e6];let r2=0;
  for(let i=0;i<mesh.nv;i++){const v=[0,1,2].map(k=>mesh.pos[i*3+k]=sub(mesh.pos[i*3+k],p[k]));for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k]);}r2=Math.max(r2,dot3(v[0],v[0],v[1],v[1],v[2],v[2]));}
  mesh.radius=sqrt(r2);mesh.box=new Float32Array(24);for(let i=0;i<8;i++)for(let k=0;k<3;k++)mesh.box[i*3+k]=(i>>k)&1?hi[k]:lo[k];
}
// Unit normal (table root) and distance of a face (0x32b30)
export function facePlane({pos,faces,plane},f){
  const a=faces[f*3]*3,b=faces[f*3+1]*3,c=faces[f*3+2]*3;
  const ex=sub(pos[b],pos[a]),ey=sub(pos[b+1],pos[a+1]),ez=sub(pos[b+2],pos[a+2]),fx=sub(pos[c],pos[b]),fy=sub(pos[c+1],pos[b+1]),fz=sub(pos[c+2],pos[b+2]);
  const nx=-sub(mul(ey,fz),mul(ez,fy)),ny=-sub(mul(ez,fx),mul(ex,fz)),nz=-sub(mul(ex,fy),mul(ey,fx)),k=invSqrtFast(dot3(nx,nx,ny,ny,nz,nz)),x=mul(nx,k),y=mul(ny,k),z=mul(nz,k),d=dot3(y,pos[a+1],x,pos[a],z,pos[a+2]);
  plane[f*4]=x;plane[f*4+1]=y;plane[f*4+2]=z;plane[f*4+3]=d;
}
// Shape between two meshes with the same faces (0x46a38): positions and normals mixed, normals made unit length again with the table root, a new plane for every face.
function mixMeshes(out,A,B,t){
  const {pos,nrm}=out,mix=(a,b)=>add(mul(sub(b,a),t),a);
  for(let i=0;i<pos.length;i++){pos[i]=mix(A.pos[i],B.pos[i]);nrm[i]=mix(A.nrm[i],B.nrm[i]);}
  for(let i=0;i<nrm.length;i+=3){const x=nrm[i],y=nrm[i+1],z=nrm[i+2],k=invSqrtFast(dot3(y,y,x,x,z,z));nrm[i]=mul(x,k);nrm[i+1]=mul(y,k);nrm[i+2]=mul(z,k);}
  for(let f=0;f<out.nf;f++)facePlane(out,f);
}
// 0x32824; the copy forgets which faces are coplanar
const copyMesh=m=>({...m,coplanar:new Uint8Array(m.nf),pos:m.pos.slice(),nrm:m.nrm.slice(),plane:m.plane.slice()});
// ---------------------------------------------------------------- scene
const NODE=0xB002,CAMERA=0xB003,TARGET=0xB004,LIGHT=0xB005,DEG=Math.PI/180;
const keyed=(track,conv,flags)=>{const K=track.map(k=>({f:k.f,t:k.t,c:k.c,b:k.b,ei:k.ei,eo:k.eo,v:conv(k.v)}));K.flags=flags===undefined?track.flags:flags;K.wrap=(track.flags&3)!==0;return K;};
const vectorTrack=t=>{const K=keyed(t,swap);tangents(K);return K;},scalarTrack=(t,length)=>{const K=keyed(t,v=>[chop(v[0]*DEG)]);tangents(K,length);return K;};
export class OriginalScene{
  // sc: parse3DS() result; materialOf(name,mesh name): {type,shade,twoSided,tex,env}
  constructor(sc,materialOf){
    this.nodes=[];this.byName={};const objects={},ids=new Map();
    this.lights=[];
    for(const n of sc.nodes){
      let node=null;if(n.type===NODE){
        const o=sc.byName[n.name];if(!o||!o.verts||!o.faces)continue;
        const mesh=buildMesh(o,name=>materialOf(name,n.name));setPivot(mesh,n.pivot);
        let rot=null;if(n.rot){rot=keyed(n.rot,v=>v);rotationKeys(rot);}
        node={name:n.name,mesh,locked:/^lock/.test(n.name),pos:n.pos&&vectorTrack(n.pos),rot,parent:null,children:[],hidden:!!(n.flags&0x800),matrix:new Float32Array(12)};objects[n.name]=node;}
      else if(n.type===LIGHT&&sc.lights[n.name]){
        const o=sc.lights[n.name],pulse=/^flash/i.test(n.name)?(n.name.length>=7?+n.name.slice(5,7):0):-1;
        node={name:n.name,pos:vectorTrack(n.pos),start:swap(o.pos),parent:null,children:[],color:o.color.map(c=>chop(c)),inner:o.inner,outer:o.outer,mult:o.mult,pulse,flare:/^glow|^flash/.test(n.name)?1:/^flare/.test(n.name)?2:0};this.lights.push(node);}
      if(node){
        ids.set(n.id,node);const parent=ids.get(n.parent);if(n.parent>=0&&n.parent!==0xffff&&parent){node.parent=parent;parent.children.unshift(node);}else this.nodes.unshift(node);}   // newest first
    }
    this.meshes=objects;
    // morph tracks (0x2f580): key = frame and name of the object whose shape is reached there; the node's own mesh is kept as one of the shapes
    for(const n of sc.nodes)if(n.morph&&objects[n.name]){
      const own=objects[n.name].mesh,keys=n.morph.map(k=>({f:k.f,ei:k.ein,eo:k.eout,mesh:k.name===n.name?own:objects[k.name].mesh}));keys.wrap=(n.morph.flags&3)!==0;
      objects[n.name].morph=keys;objects[n.name].mesh=copyMesh(own);}
    this.ambient=sc.ambient.map(c=>chop(c));
    this.cameras={};for(const n of sc.nodes)if(n.type===CAMERA){const t=sc.nodes.find(k=>k.type===TARGET&&k.name===n.name);this.cameras[n.name]={pos:vectorTrack(n.pos),target:vectorTrack(t.pos),roll:scalarTrack(n.roll,n.pos.length),fov:scalarTrack(n.fov,n.pos.length),far:sc.cams[n.name].far};}
  }
  // Draw the meshes of a frame in the original's order: a node, its children, then the next older node (0x4a8e4). Lights are nodes of the same list, so a mesh that comes
  // before a light still sees it where it was at the previous frame.
  draw(engine,frame,previous){
    const state=new Map(this.lights.map(L=>[L,this.lightAt(L,previous)])),newest=[...this.lights].reverse();
    const visit=n=>{
      if(!n.mesh)state.set(n,this.lightAt(n,frame));
      else{if(n.locked){n.matrix.set(n.mesh.rest);n.matrix.set(engine.camera.pos,9);}   // stays around the camera, as it was modelled (0x4a93b)
        else{if(n.pos)n.matrix.set(evalTrack(n.pos,frame),9);if(n.rot)quatMatrix(evalRotation(n.rot,frame),n.matrix);if(n.morph){const s=segment(n.morph,frame);if(!s.k)mixMeshes(n.mesh,s.a.mesh,s.b.mesh,s.t);}   // 0x39c10
          if(n.parent)n.matrix=matMul(n.parent.matrix,n.matrix);}
        if(!n.hidden)engine.drawMesh(n.mesh,n.matrix,newest.map(L=>state.get(L)),n);}
      n.children.forEach(visit);};
    this.nodes.forEach(visit);
  }
  // position, colour and ranges of a light (0x45d28); 'flashNN' lights pulse: half a sine over 50 frames, dark for the next 50 (0x45e50). frame null: as loaded
  lightAt(L,frame){
    const pulse=L.pulse>=0&&frame!==null,k=pulse?this.pulse(L,frame):1,inner=pulse?mul(L.inner,k):L.inner,outer=pulse?mul(L.outer,k):L.outer,[r,g,b]=L.color;
    return {pos:frame===null?L.start:evalTrack(L.pos,frame),r,g,b,outer,inner2:mul(inner,inner),outer2:mul(outer,outer),mult:L.mult};
  }
  pulse(L,frame){const m=(frame+L.pulse)%100;return m>50?0:chop(Math.sin(chop(m*0.06283185307179587)));}
  // the lights as the flare pass sees them, newest first
  flaresAt(frame){return [...this.lights].reverse().filter(L=>L.flare).map(L=>({pos:evalTrack(L.pos,frame),r:L.color[0],g:L.color[1],b:L.color[2],flare:L.flare,glow:L.inner,mult:L.mult,pulse:L.pulse>=0?this.pulse(L,frame):1}));}
  camera(name,frame,zoom=1){                                              // 0x32128, 0x30244, 0x322dc, 0x32430
    const c=this.cameras[name],pos=evalTrack(c.pos,frame),target=evalTrack(c.target,frame),roll=-evalTrack(c.roll,frame)[0],fov=Math.min(evalTrack(c.fov,frame)[0],MAX_FOV);
    return lookAt(pos,target,roll,mul(zoom,fov),c.far);
  }
}
export function lookAt(pos,target,roll,fov,far){                            // roll in radians, fov = full horizontal angle
  let [x,y,z]=[0,1,2].map(k=>sub(target[k],pos[k]));const k=div(1,sqrt(dot3(x,x,y,y,z,z)));x=mul(x,k);y=mul(y,k);z=mul(z,k);
  const h=div(1,sqrt(add(mul(x,x),mul(z,z)))),a=mul(x,h),b=mul(z,h),m=[b,0,-a,-mul(a,y),add(mul(a,x),mul(b,z)),mul(-b,y),x,y,z],cos=chop(Math.cos(roll)),sin=Math.sin(roll),view=new Float32Array(12);
  for(let i=0;i<3;i++){view[i]=add(mul(m[i],cos),chop(m[3+i]*sin));view[3+i]=add(mul(m[3+i],cos),chop(-m[i]*sin));view[6+i]=m[6+i];}
  for(let r=0;r<3;r++)view[9+r]=-dot3(view[r*3],pos[0],view[r*3+1],pos[1],view[r*3+2],pos[2]);
  const fx=chop(1/Math.tan(mul(fov,0.5)));return {view,fx,fy:mul(fx,ASPECT),near:NEAR,far,pos};
}
const ASPECT=chop(1.6),NEAR=1.5,MAX_FOV=1.5079644918441772;   // 86.4 degrees
