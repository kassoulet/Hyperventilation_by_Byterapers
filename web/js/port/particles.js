// particles.js - the particle emitters of the hallu room (spawn 0x1e8e8, update 0x1ec24) and the spikes room (0x1f544, 0x1f858), drawn by 0x32f10. One call of the scene is 7 ticks.
// The random numbers come from the C library generator (0x28182); it is shared by the whole demo and seeded by the clock, so the state at every emitter call is the reference run's (assets/pseeds.json).
import {add,sub,mul,div} from './fp.js';
import {addSprite,inSight} from './flares.js';
import {chop} from './clock.js';
const TICKS=7,DT=chop(0.1),HALF_DT2=mul(mul(DT,DT),0.5),DRAG=Math.fround(0.01),MAX=1000,f=Math.fround;
const row=(m,r,p)=>add(add(add(mul(m[r*3],p[0]),mul(m[r*3+1],p[1])),mul(m[r*3+2],p[2])),m[9+r]);
// One emitter. spec: {rate (particles per tick), life (ticks), spread, colour, mass, size, grow (per second), gravity}; origin(call, rand): start position; seeds[call]: generator state
export class Emitter{
  constructor(spec,seeds,origin){
    this.spec=spec;this.seeds=seeds;this.origin=origin;this.calls=[];seeds.forEach((s,j)=>{if(s)this.calls.push(j);});   // the scene comes back later with its particles as it left them
    this.grow=chop(Math.pow(f(spec.grow),DT));this.done=0;this.live=[];}
  // state after the update of call j; replayed from the start (or from the last frame shown) without drawing
  at(j){
    let n=0;while(n<this.calls.length&&this.calls[n]<=j)n++;if(n<this.done){this.done=0;this.live=[];}
    for(;this.done<n;this.done++){this.spawn(this.calls[this.done]);this.update();}
    return this.live;
  }
  spawn(j){
    const S=this.spec;let state=this.seeds[j]>>>0;const rand=()=>{state=(Math.imul(state,0x41c64e6d)+0x3039)>>>0;return state>>>16&0x7fff;},range=(k,o)=>add(mul(rand()%1000,k),o);
    for(let i=0;i<S.rate*TICKS&&this.live.length<MAX;i++){
      const spread=f(S.spread),tint=()=>add(mul(mul(rand()%1000,spread),0.002),-spread),tints=[tint(),tint(),tint()];
      const colour=tints.map((t,c)=>Math.max(0,Math.min(255,Math.trunc(add(mul(t,128),S.colour[c]))))),p=this.origin(j,rand),v=[range(0.01,-5),range(0.01,-5),range(0.01,-5)];
      this.live.push({p,v,colour,inverse:div(1,add(mul(rand(),2**-16),S.mass)),size:range(0.005,S.size),life:S.life});
    }
  }
  update(){                                                                 // gravity, air drag towards rest, then position and size
    const {gravity}=this.spec,out=[];
    for(const q of this.live){
      q.life-=TICKS;if(q.life<=0)continue;
      for(let k=0;k<3;k++){const v=add(q.v[k],mul(gravity[k],DT));q.v[k]=add(mul(mul(sub(0,v),DRAG),q.inverse),v);}
      for(let k=0;k<3;k++)q.p[k]=add(add(q.p[k],mul(q.v[k],DT)),mul(gravity[k],HALF_DT2));
      q.size=mul(q.size,this.grow);out.push(q);
    }
    this.live=out;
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
