// particles.js - the particle emitters of the hallu room (spawn 0x1e8e8, update 0x1ec24) the spikes room (0x1f544, 0x1f858) the flesh scene (0x23d48, 0x2406c) and the tv scene (0x21670, 0x30a48), drawn by 0x32f10. One call of the scene is EVENT_GRID ticks.
// The random numbers come from the generator that the whole demo shares; random.js knows its state at every emitter call.
import {add,sub,mul,div} from './fp.js';
import {addSprite,inSight} from './flares.js';
import {chop,EVENT_GRID,FRAME_TIME} from './clock.js';
import {nextState,spawnCounts,valueOf} from './random.js';
const TICKS=EVENT_GRID,DT=FRAME_TIME,HALF_DT2=mul(mul(DT,DT),0.5),DRAG=Math.fround(0.01),RECENT=12,f=Math.fround;
const row=(m,r,p)=>add(add(add(mul(m[r*3],p[0]),mul(m[r*3+1],p[1])),mul(m[r*3+2],p[2])),m[9+r]);
// One emitter. spec: {rate (particles per tick), life (ticks), spread, colour, mass, size, grow (per second), gravity}; seeds[call]: generator state
export class Emitter{
  // origin(call, rand, i): start of the i-th new particle; launch(call, rand): its speed, where it is not the same random range on every axis
  constructor(spec,seeds,origin,launch=null){
    this.spec=spec;this.launch=launch;this.seeds=seeds;this.origin=origin;this.calls=[];seeds.forEach((s,j)=>{if(s)this.calls.push(j);});   // the scene comes back later with its particles as it left them
    this.counts=spawnCounts(spec,this.calls.length);this.lives=Math.ceil(spec.life/TICKS);                       // calls that a particle lives for, that of its birth included
    this.grow=chop(Math.pow(f(spec.grow),DT));this.states=new Map([[0,[]]]);}
  // Particles after the update of call j. The states of the last few calls are kept (the picture feedback draws the frame before again) and carried on from; after a seek see replay()
  at(j){
    const {states,calls}=this;let n=0;while(n<calls.length&&calls[n]<=j)n++;
    let k=n;while(k>0&&n-k<RECENT&&!states.has(k))k--;
    if(!states.has(k)){states.set(n,this.replay(n));k=n;}
    for(;k<n;k++)states.set(k+1,[...states.get(k),...this.spawn(k)].map(q=>this.move(q,1)).filter(q=>q.life>0));
    for(const old of states.keys())if(Math.abs(old-n)>RECENT)states.delete(old);
    return states.get(n);
  }
  // The particles do not act on each other: each one that is still alive after n calls is moved from its birth in one go
  replay(n){
    const live=[];for(let k=Math.max(0,n-this.lives+1);k<n;k++)for(const q of this.spawn(k))live.push(this.move(q,n-k));
    return live;}
  // the particles made in the k-th call
  spawn(k){
    const S=this.spec,j=this.calls[k],made=[];let state=this.seeds[j]>>>0;const rand=()=>valueOf(state=nextState(state)),range=(k,o)=>add(mul(rand()%1000,k),o);
    for(let i=0;i<this.counts[k];i++){
      const spread=f(S.spread),tint=()=>add(mul(mul(rand()%1000,spread),0.002),-spread),tints=[tint(),tint(),tint()],[speed,least]=S.speed||[0.01,-5];
      const colour=tints.map((t,c)=>Math.max(0,Math.min(255,Math.trunc(add(mul(t,128),S.colour[c]))))),p=this.origin(j,rand,i),v=this.launch?this.launch(j,rand):[range(speed,least),range(speed,least),range(speed,least)];
      made.push({p,v,colour,inverse:div(1,S.sameMass?S.mass:add(mul(rand(),2**-16),S.mass)),size:S.sameSize?S.size:range(0.005,S.size),life:S.life});
    }
    return made;
  }
  // a particle some updates later: gravity, air drag towards rest, then position and size
  move(q,updates){
    const {gravity,drag=DRAG}=this.spec,{inverse}=q,v=[0,0,0],p=[0,0,0];let size=q.size;
    for(let k=0;k<3;k++){
      const pull=mul(gravity[k],DT),drop=mul(gravity[k],HALF_DT2);let speed=q.v[k],place=q.p[k];
      for(let i=0;i<updates;i++){const fall=add(speed,pull);speed=add(mul(mul(sub(0,fall),drag),inverse),fall);place=add(add(place,mul(speed,DT)),drop);}
      v[k]=speed;p[k]=place;}
    for(let i=0;i<updates;i++)size=mul(size,this.grow);
    return {p,v,colour:q.colour,inverse,size,life:q.life-updates*TICKS};
  }
}
export function drawParticles(engine,emitter,j,image){                      // 0x32f10: a glowing square, dimmer with age; not drawn when it is small on screen or its centre is hidden
  const {camera,lens,raster}=engine,m=new Float32Array(camera.view);for(const k of [0,1,2,9])m[k]=mul(m[k],camera.fx);for(const k of [3,4,5,10])m[k]=mul(m[k],camera.fy);
  for(const q of emitter.at(j)){
    const z=row(m,2,q.p);if(z<camera.near||z>camera.far||mul(q.size,lens.scale)<z)continue;
    const s=mul(div(1,z),lens.scale),sx=add(mul(row(m,0,q.p),s),lens.cx),sy=sub(lens.cy,mul(mul(row(m,1,q.p),s),lens.aspect));if(!inSight(engine,sx,sy,z))continue;
    const w=mul(mul(q.size,2),s),age=div(q.life,emitter.spec.life);addSprite(raster,image,sx,sy,w,w,q.colour.map(c=>Math.trunc(mul(c,age))),false);
  }
}
export const SPARKS={rate:1,life:200,spread:0.4,colour:[100,40,25],mass:4.1,size:3,grow:1.02,gravity:[0,-1,0]};       // hallu room, at three lights
export const DUST={rate:2,life:900,spread:0.01,colour:[25,45,28],mass:1.1,size:8,grow:1.14,gravity:[0,f(40.1),0]};     // spikes room, rising from below
export const FOUNTAIN={rate:7,life:250,spread:0.1,colour:[100,40,25],mass:f(4.1),sameMass:true,size:30,grow:1.02,speed:[0.5,-250],drag:f(0.001),max:2000,gravity:[0,-1,0]};       // flesh scene (0x23d48, 0x2406c), from the middle of the balls
export const CONFETTI={rate:2,life:120,spread:0.1,colour:[5,64,50],mass:f(4.1),size:2,sameSize:true,grow:1,max:2000,gravity:[0,f(40.1),0]};         // tv scene (0x21670, 0x30a48), from the camera
