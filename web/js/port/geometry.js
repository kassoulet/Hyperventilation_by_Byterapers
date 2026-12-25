// geometry.js - the original's mesh pipeline (0x4a8e4): bounding-box test, back faces, transform, per-vertex light, clipping, projection and the depth-sorted polygon list,
// which ends in raster3d.js. Matrices are 12 floats: three rows, then the translation. All arithmetic is rounded as the original's x87 does (fp.js).
import {add,sub,mul,div} from './fp.js';
import {VertexPool} from './raster3d.js';
const TRANSFORMED=1,PROJECTED=2,LIT=4;                                       // vertex state bits
const TOP=1,BOTTOM=2,RIGHT=4,LEFT=8,NEAR=0x10,FAR=0x20,OUTSIDE=0x3f;         // clip flags, one bit per frustum plane
const BLENDED=5,BUMPED=7;                                                             // face type: texture averaged with the environment picture
const ENVMAP=0x40;                                                           // face type bit: environment coordinates from the vertex normal
const MAXVERT=24000,MAXPOLY=8000,BUCKETS=5000;
export const LIGHT_MAX=250;
const f32=new Float32Array(1),i32=new Int32Array(f32.buffer);
const dot3=(a,x,b,y,c,z)=>add(add(mul(a,x),mul(b,y)),mul(c,z));              // the engine always adds the third product last
// c = a*b (0x30040)
export function matMul(a,b,c=new Float32Array(12)){
  for(let r=0;r<3;r++){const x=a[r*3],y=a[r*3+1],z=a[r*3+2];for(let k=0;k<3;k++)c[r*3+k]=dot3(x,b[k],y,b[3+k],z,b[6+k]);c[9+r]=add(dot3(x,b[9],y,b[10],z,b[11]),a[9+r]);}
  return c;
}
// inverse of a rotation + translation (0x4aa8e)
export function matInverse(m,c=new Float32Array(12)){
  for(let r=0;r<3;r++){for(let k=0;k<3;k++)c[r*3+k]=m[k*3+r];c[9+r]=-dot3(c[r*3],m[9],c[r*3+1],m[10],c[r*3+2],m[11]);}
  return c;
}
const row=(m,r,x,y,z)=>add(dot3(m[r*3],x,m[r*3+1],y,m[r*3+2],z),m[9+r]);
export const transform=(m,p)=>[row(m,0,p[0],p[1],p[2]),row(m,1,p[0],p[1],p[2]),row(m,2,p[0],p[1],p[2])];
// 1/sqrt(x) and sqrt(x) by table on the top 11 mantissa bits and the lowest exponent bit (tables 0x145140 and 0x141140)
// built by 0x267d0, here rounded to nearest
const invSqrtTable=new Int32Array(4096),sqrtTable=new Int32Array(4096);
for(let i=0;i<4096;i++){const x=(1+(i&0x7ff)/2048)*(i&0x800?1:2);f32[0]=1/Math.sqrt(x);invSqrtTable[i]=(i32[0]-0x3f800000&0x7f800000)|(i32[0]&0x7fffff);f32[0]=Math.sqrt(x);sqrtTable[i]=i32[0]&0x7fffff;}
export function invSqrtFast(x){f32[0]=x;const b=i32[0];i32[0]=((-((b+b-0x7f000000)&0xfe000000)>>2)+0x3f800000+invSqrtTable[(b&0xfff000)>>12])&0x7fffffff;return f32[0];}
function sqrtFast(x){f32[0]=x;const b=i32[0];i32[0]=((((b+b-0x7f000000)|0)>>2)+0x3f800000&0x7f800000)|sqrtTable[(b&0xfff000)>>12];return f32[0];}

export class Engine3D{
  // lens: the constants of the projection {scale,cx,cy,aspect,depthScale,bucketScale}
  constructor(raster,lens){
    this.raster=raster;this.lens=lens;this.P=new VertexPool(MAXVERT);this.envU=this.P.envU;this.envV=this.P.envV;
    this.pv=new Int32Array(MAXPOLY*3);this.puv=new Float32Array(MAXPOLY*6);this.pback=new Uint8Array(MAXPOLY);this.plit=new Uint8Array(MAXPOLY);this.ptex=new Array(MAXPOLY).fill(null);this.penv=new Array(MAXPOLY).fill(null);this.next=new Int32Array(MAXPOLY);
    this.bucket=new Int32Array(BUCKETS);this.m=new Float32Array(12);this.objectView=new Float32Array(12);this.toObject=new Float32Array(12);
    this.inV=[];this.inUV=[];this.outV=[];this.outUV=[];
  }
  // camera: {view (rotation + translation), fx, fy (1/tan of half the field of view), near, far, pos (world)}; ambient 0..255; fog: depth factor or 0
  begin(camera,ambient,fog){this.camera=camera;this.ambient=ambient.map(c=>add(c,2));this.fog=fog;this.nv=0;this.np=0;this.bucket.fill(-1);}
  drawMesh(mesh,object,lights){
    const {camera,m,P}=this,view=matMul(camera.view,object,this.objectView);
    m.set(view);for(const k of [0,1,2,9])m[k]=mul(m[k],camera.fx);for(const k of [3,4,5,10])m[k]=mul(m[k],camera.fy);
    const seen=this.boxVisible(mesh.box);if(!seen)return;
    const inv=matInverse(object,this.toObject),eye=transform(inv,camera.pos);
    this.lights=this.lightsNear(lights,inv,mesh.radius);this.mesh=mesh;
    const base=this.base=this.nv;this.nv+=mesh.nv;P.state.fill(0,base,this.nv);
    const {faces,plane,coplanar}=mesh;let skip=1,behind=false;
    for(let f=0;f<mesh.nf;f++){
      if(--skip===0){                                                         // one plane test for a run of coplanar faces
        const [a,b,c,d]=plane.subarray(f*4,f*4+4);
        behind=add(add(mul(eye[0],a),mul(eye[1],b)),sub(mul(eye[2],c),d))<0;skip=coplanar[f]+1;}
      const mat=mesh.material[f];let back=0;
      if(behind){if(!mat.twoSided)continue;back=1;behind=false;}              // the flag is cleared with the first face of a two-sided run (0x4ac6b)
      const v0=base+faces[f*3],v1=base+faces[f*3+1],v2=base+faces[f*3+2],env=mat.type&ENVMAP;
      if(seen===1){this.toView(v0,env);this.toView(v1,env);this.toView(v2,env);}
      else{
        this.toViewClip(v0,env);this.toViewClip(v1,env);this.toViewClip(v2,env);
        const c0=P.clip[v0],c1=P.clip[v1],c2=P.clip[v2];
        if(c0|c1|c2){if(c0&c1&c2&OUTSIDE)continue;
          if(mat.shade)this.lightFace(v0,v1,v2);this.clipFace(f,v0,v1,v2,mat,back);continue;}
      }
      if(mat.shade)this.lightFace(v0,v1,v2);
      if(seen!==1){this.project(v0);this.project(v1);this.project(v2);}
      this.emit(v0,v1,v2,mesh.uv,f*6,mat,back);
    }
  }
  // 0 = outside one plane, 1 = completely inside, 2 = needs clipping (0x440a4)
  boxVisible(box){let any=0,all=0xbf;for(let i=0;i<8;i++){const c=this.clipFlags(row(this.m,0,box[i*3],box[i*3+1],box[i*3+2]),row(this.m,1,box[i*3],box[i*3+1],box[i*3+2]),row(this.m,2,box[i*3],box[i*3+1],box[i*3+2]));any|=c;all&=c;}
    return !any?1:all&OUTSIDE?0:2;}
  clipFlags(x,y,z){let c=z<this.camera.near?NEAR:z>this.camera.far?FAR:0;if(x>z)c|=RIGHT;else if(-z>x)c|=LEFT;if(y>z)c|=TOP;else if(-z>y)c|=BOTTOM;return c;}   // 0x44020
  toView(v,env){                                                              // transform and project (0x4b0a0, 0x4b178)
    const P=this.P;if(P.state[v]&PROJECTED)return;this.position(v);if(env)this.envCoords(v);this.project(v);P.state[v]|=TRANSFORMED;}
  toViewClip(v,env){                                                          // transform and clip flags (0x4af18, 0x4afac)
    const P=this.P;if(P.state[v]&TRANSFORMED)return;P.state[v]|=TRANSFORMED;this.position(v);P.clip[v]=this.clipFlags(P.x[v],P.y[v],P.z[v]);if(env)this.envCoords(v);}
  position(v){const {P,m}=this,p=this.mesh.pos,i=(v-this.base)*3;P.x[v]=row(m,0,p[i],p[i+1],p[i+2]);P.y[v]=row(m,1,p[i],p[i+1],p[i+2]);P.z[v]=row(m,2,p[i],p[i+1],p[i+2]);P.clip[v]=0;}
  envCoords(v){const n=this.mesh.nrm,i=(v-this.base)*3,m=this.objectView;
    this.envU[v]=add(mul(dot3(m[0],n[i],m[1],n[i+1],m[2],n[i+2]),0.5),0.5);this.envV[v]=sub(0.5,mul(dot3(m[3],n[i],m[4],n[i+1],m[5],n[i+2]),0.5));}
  project(v){
    const {P,lens}=this;if(P.state[v]&PROJECTED)return;P.state[v]|=PROJECTED;
    const iz=div(1,P.z[v]),s=mul(lens.scale,iz);P.depth[v]=mul(P.z[v],lens.depthScale);P.iz[v]=iz;
    P.sx[v]=add(mul(P.x[v],s),lens.cx);P.sy[v]=sub(lens.cy,mul(mul(s,P.y[v]),lens.aspect));
  }
  // Lights that reach the mesh, in object space (0x462c8). The distance is sqrt(2x^2+y^2): the original adds x^2 twice and leaves z out.
  lightsNear(lights,inv,radius){
    const near=[];
    for(const L of lights){const p=transform(inv,L.pos),d=sqrtFast(add(mul(p[0],p[0]),add(mul(p[1],p[1]),mul(p[0],p[0]))));if(sub(d,radius)<L.outer)near.unshift({...L,p});}
    return near;
  }
  lightFace(v0,v1,v2){this.light(v0);this.light(v1);this.light(v2);}
  light(v){                                                                   // 0x4672b; result is colour * 16384, i.e. 16.16 rows of the shade table
    const {P,mesh}=this;if(P.state[v]&LIT)return;P.state[v]|=LIT;
    const i=(v-this.base)*3,x=mesh.pos[i],y=mesh.pos[i+1],z=mesh.pos[i+2],nx=mesh.nrm[i],ny=mesh.nrm[i+1],nz=mesh.nrm[i+2];let [r,g,b]=this.ambient;
    for(const L of this.lights){
      const dx=sub(L.p[0],x),dy=sub(L.p[1],y),dz=sub(L.p[2],z),facing=dot3(dx,nx,dy,ny,dz,nz);if(!(facing>0))continue;
      const d2=dot3(dx,dx,dy,dy,dz,dz);if(d2>L.outer2)continue;
      let fall=1;if(d2>L.inner2){const t=div(sub(L.outer2,d2),sub(L.outer2,L.inner2));fall=mul(sub(3,mul(t,2)),mul(t,t));}
      const k=mul(mul(mul(fall,L.mult),facing),invSqrtFast(d2));r=add(mul(k,L.r),r);g=add(mul(k,L.g),g);b=add(mul(k,L.b),b);
    }
    r=mul(Math.min(r,LIGHT_MAX),16384);g=mul(Math.min(g,LIGHT_MAX),16384);b=mul(Math.min(b,LIGHT_MAX),16384);
    if(this.fog){const k=Math.min(1,Math.max(0,sub(1,mul(P.z[v],this.fog))));r=mul(r,k);g=mul(g,k);b=mul(b,k);}
    P.r[v]=r;P.g[v]=g;P.b[v]=b;
  }
  // Clip against far, near and the four sides in that order, then cut the rest into a fan (0x44320)
  clipFace(f,v0,v1,v2,mat,back){
    const uv=this.mesh.uv,P=this.P;let V=this.inV,T=this.inUV,W=this.outV,S=this.outUV,n=3;
    V[0]=v0;V[1]=v1;V[2]=v2;for(let k=0;k<6;k++)T[k]=uv[f*6+k];
    for(let plane=5,bit=FAR;plane>=0;plane--,bit>>=1){
      let out=0;
      for(let i=0;i<n;i++){
        const j=i+1===n?0:i+1,a=P.clip[V[i]]&bit,b=P.clip[V[j]]&bit;
        if(!a){W[out]=V[i];S[out*2]=T[i*2];S[out*2+1]=T[i*2+1];out++;}
        if(a!==b){if(a)this.cut(plane,V,T,j,i,W,S,out,mat);else this.cut(plane,V,T,i,j,W,S,out,mat);out++;}
      }
      [V,W]=[W,V];[T,S]=[S,T];n=out;
    }
    for(let i=0;i<n;i++)this.project(V[i]);
    const fan=this.fan||(this.fan=new Float32Array(6));
    for(let i=1;i+1<n;i++){fan[0]=T[0];fan[1]=T[1];fan[2]=T[i*2];fan[3]=T[i*2+1];fan[4]=T[i*2+2];fan[5]=T[i*2+3];this.emit(V[0],V[i],V[i+1],fan,0,mat,back);}
  }
  // New vertex on the edge from an inside corner to an outside one (0x446e0)
  cut(plane,V,T,inside,outside,W,S,out,mat){
    const {P,camera}=this,a=V[inside],b=V[outside],v=this.nv++,limit=plane===5?camera.far:camera.near;
    const side=q=>plane>=4?sub(P.z[q],limit):add(plane&1?(plane===1?P.y[q]:P.x[q]):-(plane===0?P.y[q]:P.x[q]),P.z[q]);
    const da=side(a);let span=sub(da,side(b));if(!(Math.abs(span)>0.001))span=mul(span<0?-1:1,0.001);
    const t=div(da,span),s=sub(1,t),mix=(p,q)=>add(mul(t,q),mul(s,p));
    for(const k of [P.x,P.y,P.z,P.r,P.g,P.b])k[v]=mix(k[a],k[b]);
    if(mat.type&ENVMAP){this.envU[v]=mix(this.envU[a],this.envU[b]);this.envV[v]=mix(this.envV[a],this.envV[b]);}
    S[out*2]=mix(T[inside*2],T[outside*2]);S[out*2+1]=mix(T[inside*2+1],T[outside*2+1]);W[out]=v;
    P.state[v]=TRANSFORMED|LIT;P.clip[v]=this.clipFlags(P.x[v],P.y[v],P.z[v]);
  }
  // Into the depth bucket of the nearest corner, last in first out (0x2aff8)
  emit(v0,v1,v2,uv,o,mat,back){
    const z=this.P.z,k=this.lens.bucketScale,d=Math.min(Math.trunc(mul(z[v0],k)),Math.trunc(mul(z[v1],k)),Math.trunc(mul(z[v2],k)));if(d<=0||d>=BUCKETS)return;
    const i=this.np++;this.pv[i*3]=v0;this.pv[i*3+1]=v1;this.pv[i*3+2]=v2;this.pback[i]=back;this.plit[i]=mat.shade&2;this.next[i]=this.bucket[d];this.bucket[d]=i;
    this.penv[i]=(mat.type&7)===BLENDED||(mat.type&7)===BUMPED?mat.env:null;
    if((mat.type&7)===4){this.ptex[i]=mat.env;for(let c=0;c<3;c++){const v=this.pv[i*3+c];this.puv[i*6+c*2]=this.envU[v];this.puv[i*6+c*2+1]=this.envV[v];}}
    else{this.ptex[i]=mat.tex;for(let c=0;c<6;c++)this.puv[i*6+c]=uv[o+c];}
  }
  finish(){                                                                   // draw nearest first (0x2af7f)
    const {pv,puv,raster,P}=this;
    for(let d=0;d<BUCKETS;d++)for(let i=this.bucket[d];i>=0;i=this.next[i])raster.triangle(P,pv[i*3],pv[i*3+1],pv[i*3+2],puv,i*6,this.pback[i],this.ptex[i],this.plit[i]!==0,this.penv[i]);
  }
}
