// particles.js - the particle emitters of the hallu room (spawn 0x1e8e8, update 0x1ec24) the spikes room (0x1f544, 0x1f858) the flesh scene (0x23d48, 0x2406c) and the tv scene (0x21670, 0x30a48), drawn by 0x32f10. One call of the scene is 7 ticks.
// The random numbers come from the C library generator (0x28182); it is shared by the whole demo and seeded by the clock, so the state at every emitter call is the reference run's (assets/pseeds.json).
import {add,sub,mul,div} from './fp.js';
import {addSprite,inSight} from './flares.js';
import {chop} from './clock.js';
const TICKS=7,DT=chop(0.1),HALF_DT2=mul(mul(DT,DT),0.5),DRAG=Math.fround(0.01),MAX=1000,RECENT=12,CHECKPOINT=16,f=Math.fround;
const row=(m,r,p)=>add(add(add(mul(m[r*3],p[0]),mul(m[r*3+1],p[1])),mul(m[r*3+2],p[2])),m[9+r]);
// One emitter. spec: {rate (particles per tick), life (ticks), spread, colour, mass, size, grow (per second), gravity}; seeds[call]: generator state
export class Emitter{
  // origin(call, rand, i): start of the i-th new particle; launch(call, rand): its speed, where it is not the same random range on every axis
  constructor(spec,seeds,origin,launch=null){
    this.spec=spec;this.launch=launch;this.seeds=seeds;this.origin=origin;this.calls=[];seeds.forEach((s,j)=>{if(s)this.calls.push(j);});   // the scene comes back later with its particles as it left them
    this.grow=chop(Math.pow(f(spec.grow),DT));this.states=[[]];}
  // Particles after the update of call j. States already computed are kept while they are likely to be asked for again: the last few calls (the picture feedback draws the frame
  // before again) and every 16th (seeking back); a missing one is replayed from the nearest earlier state, without drawing.
  at(j){
    const {states,calls}=this;let n=0;while(n<calls.length&&calls[n]<=j)n++;
    let k=n;while(!states[k])k--;
    for(;k<n;k++){states[k+1]=this.update(this.spawn(states[k],calls[k]));const old=k+1-RECENT;if(old>0&&old%CHECKPOINT)states[old]=undefined;}
    return states[n];
  }
  // neither changes the list or the particles it is given
  spawn(before,j){
    const S=this.spec,live=before.slice();let state=this.seeds[j]>>>0;const rand=()=>{state=(Math.imul(state,0x41c64e6d)+0x3039)>>>0;return state>>>16&0x7fff;},range=(k,o)=>add(mul(rand()%1000,k),o);
    for(let i=0;i<S.rate*TICKS&&live.length<(S.max||MAX);i++){
      const spread=f(S.spread),tint=()=>add(mul(mul(rand()%1000,spread),0.002),-spread),tints=[tint(),tint(),tint()],[speed,least]=S.speed||[0.01,-5];
      const colour=tints.map((t,c)=>Math.max(0,Math.min(255,Math.trunc(add(mul(t,128),S.colour[c]))))),p=this.origin(j,rand,i),v=this.launch?this.launch(j,rand):[range(speed,least),range(speed,least),range(speed,least)];
      live.push({p,v,colour,inverse:div(1,S.sameMass?S.mass:add(mul(rand(),2**-16),S.mass)),size:S.sameSize?S.size:range(0.005,S.size),life:S.life});
    }
    return live;
  }
  update(live){                                                               // gravity, air drag towards rest, then position and size
    const {gravity,drag=DRAG}=this.spec,out=[];
    for(const q of live){
      const life=q.life-TICKS;if(life<=0)continue;const v=[0,0,0],p=[0,0,0];
      for(let k=0;k<3;k++){const fall=add(q.v[k],mul(gravity[k],DT));v[k]=add(mul(mul(sub(0,fall),drag),q.inverse),fall);p[k]=add(add(q.p[k],mul(v[k],DT)),mul(gravity[k],HALF_DT2));}
      out.push({p,v,colour:q.colour,inverse:q.inverse,size:mul(q.size,this.grow),life});
    }
    return out;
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
