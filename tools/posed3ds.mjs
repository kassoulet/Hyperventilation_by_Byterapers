// posed3ds.mjs - meshes, camera paths and lights of a 3DS file at a frame, for export_meshes.mjs only (viewer and figures). Not the player's code: that is web/js/port/scene3d.js.
import {evalVec,evalRot,evalScalar,ease} from '../web/js/s3ds.js';
const W=320,rad=Math.PI/180;
// ---------------------------------------------------------------- vector helpers
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const norm=(a)=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];};
function qrot(q,v){const [x,y,z,w]=q;const tx=2*(y*v[2]-z*v[1]),ty=2*(z*v[0]-x*v[2]),tz=2*(x*v[1]-y*v[0]);return [v[0]+w*tx+(y*tz-z*ty),v[1]+w*ty+(z*tx-x*tz),v[2]+w*tz+(x*ty-y*tx)];}
// ---------------------------------------------------------------- camera
export class Camera{
  constructor(pos,target,roll,fov){this.pos=pos;this.f=norm(sub(target,pos));
    const up=Math.abs(this.f[2])>0.999?[0,1,0]:[0,0,1];let r=norm(cross(this.f,up));let u=cross(r,this.f);
    roll=-roll;const c=Math.cos(roll*rad),s=Math.sin(roll*rad);this.r=[r[0]*c+u[0]*s,r[1]*c+u[1]*s,r[2]*c+u[2]*s];this.u=[u[0]*c-r[0]*s,u[1]*c-r[1]*s,u[2]*c-r[2]*s];
    // the engine treats the 3DS FOV as the *vertical* field of the 320x200 viewport (measured: tan(vfov/2)=1.065 for FOV 94.29, horizontal = 1.6x)
    fov=Math.min(fov,86.4);   // measured from the engine matrix: the original never goes beyond a 86.4 degree field of view (space and tv cameras are 94.29 in the file)
    this.fov=fov;this.focal0=(W/2)/(Math.tan(fov*rad/2)*0.9882*1.6);this.pfocal=160/Math.tan(fov*rad/2);this.focal=this.pfocal;}   // focal = pfocal for all scenes but space (kept focal0, the first empirical calibration, which fits it ~1/255 better); pfocal: the camera matrix 0x149914 as the particle projector 0x32f10 uses it (x' = xv/tan(fov/2), screen = 159.5 + 160*x'/z)
  toView(p){const d=sub(p,this.pos);return [dot(d,this.r),dot(d,this.u),dot(d,this.f)];}
  dirToView(n){return [dot(n,this.r),dot(n,this.u),dot(n,this.f)];}
}
export function lightRecord(R,t){let lo=0,hi=R.length;while(lo<hi){const m=(lo+hi)>>1;if(R[m][0]<t-1e-4)lo=m+1;else hi=m;}const r=R[lo];return r&&r[0]-t<0.1?r[1]:null;}
// ---------------------------------------------------------------- 3DS scene instance
export class Scene3D{
  constructor(sc){
    this.sc=sc;this.meshes=[];
    for(const n of sc.nodes){
      if(n.type!==0xB002)continue;const o=sc.byName[n.name];if(!o||!o.verts||!o.faces)continue;
      const M=o.xform||[1,0,0,0,1,0,0,0,1,0,0,0],org=[M[9],M[10],M[11]],nz=(v)=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);},bx=nz([M[0],M[1],M[2]]),by=nz([M[3],M[4],M[5]]),bz=nz([M[6],M[7],M[8]]);   // the original's local axes are normalised (hallu04: |axis y| = 2.055, the node's scale track supplies it; checked against the emulator's vertex records)
      const nv=o.verts.length/3,loc=new Float32Array(nv*3);
      for(let i=0;i<nv;i++){const d=[o.verts[i*3]-org[0]-n.pivot[0]*0,o.verts[i*3+1]-org[1],o.verts[i*3+2]-org[2]];
        loc[i*3]=dot(d,bx)-n.pivot[0];loc[i*3+1]=dot(d,by)-n.pivot[1];loc[i*3+2]=dot(d,bz)-n.pivot[2];}
      // smooth vertex normals (position-welded face-normal average)
      const nf=o.faces.length/3,nrm=new Float32Array(nv*3),cnt=new Float32Array(nv);
      for(let i=0;i<nf;i++){const a=o.faces[i*3],b=o.faces[i*3+1],c=o.faces[i*3+2];
        const e1=[loc[b*3]-loc[a*3],loc[b*3+1]-loc[a*3+1],loc[b*3+2]-loc[a*3+2]],e2=[loc[c*3]-loc[a*3],loc[c*3+1]-loc[a*3+1],loc[c*3+2]-loc[a*3+2]];
        const fn=norm(cross(e1,e2));for(const v of [a,b,c]){nrm[v*3]+=fn[0];nrm[v*3+1]+=fn[1];nrm[v*3+2]+=fn[2];cnt[v]++;}}
      for(let v=0;v<nv;v++)if(cnt[v])for(let k=0;k<3;k++)nrm[v*3+k]/=cnt[v];   // 0x2de6b: sum / face count, NOT renormalised (the lighter's D.N uses this shortened normal)
      const faceMat=new Array(nf).fill(null);for(const mm of o.mat)for(const f of mm.faces)faceMat[f]=mm.name;if(o.faceMatFull)for(let i=0;i<nf;i++)if(faceMat[i]===null)faceMat[i]=o.faceMatFull[i];
      this.meshes.push({node:n,obj:o,loc,nrm,loc0:loc.slice(),nrm0:nrm.slice(),nv,nf,faceMat,wv:new Float32Array(nv*3),wn:new Float32Array(nv*3)});
    }
  }
  nodeXform(n,f){
    const p=evalVec(n.pos,f,3,[0,0,0]),q=evalRot(n.rot,f),s=[1,1,1];return {p,q,s};   // the original's object matrices carry no node scale (hallu blades: matrix rows are unit length although the track scales y by 2.055)
  }
  // world-space geometry at 3DS frame f
  pose(f){
    if(!this._mt){this._mt=true;this.byName={};for(const m of this.meshes)this.byName[m.node.name]=m;
      for(const m of this.meshes)if(m.node.morph){m.morphKeys=m.node.morph;for(const k of m.node.morph)if(k.name!==m.node.name&&this.byName[k.name])this.byName[k.name].hidden=true;}}   // the other targets are never drawn
    for(const m of this.meshes){
      if(m.morphKeys){const K=m.morphKeys;let i=0;while(i<K.length-2&&f>=K[i+1].f)i++;                                          // 3DS morph track: blend the two neighbouring targets
        const a=this.byName[K[i].name]||m,b=this.byName[K[Math.min(i+1,K.length-1)].name]||m,t0=K.length>1?Math.min(1,Math.max(0,(f-K[i].f)/Math.max(1,K[i+1].f-K[i].f))):0,t=ease(t0,K[i].eout,K[Math.min(i+1,K.length-1)].ein);
        if(a.nv===m.nv&&b.nv===m.nv){for(let j=0;j<m.nv*3;j++){m.loc[j]=a.loc0[j]+(b.loc0[j]-a.loc0[j])*t;m.nrm[j]=a.nrm0[j]+(b.nrm0[j]-a.nrm0[j])*t;}}}
      const {p,q,s}=this.nodeXform(m.node,f);
      for(let i=0;i<m.nv;i++){const v=qrot(q,[m.loc[i*3]*s[0],m.loc[i*3+1]*s[1],m.loc[i*3+2]*s[2]]);m.wv[i*3]=v[0]+p[0];m.wv[i*3+1]=v[1]+p[1];m.wv[i*3+2]=v[2]+p[2];
        const n=qrot(q,[m.nrm[i*3],m.nrm[i*3+1],m.nrm[i*3+2]]);m.wn[i*3]=n[0];m.wn[i*3+1]=n[1];m.wn[i*3+2]=n[2];}
    }
  }
  camera(name,f){
    const sc=this.sc;let cn=null,tn=null;
    for(const n of sc.nodes){if(n.name!==name)continue;if(n.type===0xB003)cn=n;else if(n.type===0xB004)tn=n;}
    const c=sc.cams[name];if(!cn||!c)return null;
    const pos=evalVec(cn.pos,f,3,c.pos),tgt=tn?evalVec(tn.pos,f,3,c.target):c.target;
    const roll=evalScalar(cn.roll,f,c.roll||0);
    let fov=cn.fov&&cn.fov.length?evalScalar(cn.fov,f,60):2*Math.atan(36/(2*(c.lens||50)))/rad;
    return new Camera(pos,tgt,roll,fov);
  }
  // point lights of the file at 3DS frame f / music time t, as the original's per-vertex lighter (0x463ec) sees them: world position, colour 0..255,
  // squared inner/outer range, multiplier. The 'flash' lights' ranges are animated by the original's scene code (a chase: range = base*max(0,cos)); that animation was
  // sampled from the original (tools/bake_lights.py, assets/lightanim.json) and is replayed here. A light with outer range 0 never contributes (d2 > 0 always true).
  lightsAt(f,t){
    const rec=this.lrec&&t!==undefined?lightRecord(this.lrec,t):null;   // exact light list of the original's lighter for that frame (see WRITEUP-asm.md 25)
    if(rec)return rec.filter(l=>l[7]>0).map(l=>({pos:[l[3],l[5],l[4]],col:[l[0],l[1],l[2]],in2:l[6],out2:l[7],mult:l[8]}));
    if(!this._rank){this._rank={};const seen={};for(const n of this.sc.nodes){if(n.type!==0xB005)continue;const l=this.sc.lights[n.name];if(!l)continue;
      const c=l.color.map(Math.round).join(',');const r=seen[c]=(seen[c]||0);seen[c]++;this._rank[n.name]=c+'#'+r;}}
    const out=[];
    for(const n of this.sc.nodes){if(n.type!==0xB005)continue;const l=this.sc.lights[n.name];if(!l||l.off)continue;
      let inner=l.inner,outer=l.outer;const a=this.anim&&this.anim[this._rank[n.name]];
      if(a&&t!==undefined){const g=a.find(s=>t>=s.t0&&t<=s.t0+(s.out.length-1)*s.dt)||(t<a[0].t0?a[0]:a[a.length-1]);
        const x=Math.min(g.out.length-1,Math.max(0,(t-g.t0)/g.dt)),i=Math.min(g.out.length-2,x|0),w=x-i;
        if(g.out.length>1){inner=g.in[i]+(g.in[i+1]-g.in[i])*w;outer=g.out[i]+(g.out[i+1]-g.out[i])*w;}else{inner=g.in[0];outer=g.out[0];}}
      if(!(outer>0))continue;
      out.push({pos:evalVec(n.pos,f,3,l.pos),col:l.color,in2:inner*inner,out2:outer*outer,mult:l.mult});}
    return out;}
  lightPos(name,f){const sc=this.sc;for(const n of sc.nodes)if(n.type===0xB005&&n.name===name){const l=sc.lights[name];return evalVec(n.pos,f,3,l?l.pos:[0,0,0]);}return null;}
}
