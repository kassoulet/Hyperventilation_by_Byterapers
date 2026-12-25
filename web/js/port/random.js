// random.js - every random value of the demo. The original has one generator for everything (0x28182, the C library's rand), and in the running demo only the users below call it, always
// in the same order within a frame. So all values follow from the state it starts with. That state comes from the clock (srand(time)); START is the one of the reference run.
// The number of calls depends on how often a frame is drawn, so it is computed for one frame per K ticks.
import {RUN} from './run.js';
import {TICKS,EVENT_GRID,eventFrame,layerAt} from './clock.js';
const START=RUN.seed,K=EVENT_GRID,FRAMES=Math.ceil(13300/K);     // the music ends at tick 13265
const BLUR=0x1e210,SHAKE=0x1e260,ROWS=200;
export const nextState=state=>(Math.imul(state,0x41c64e6d)+0x3039)>>>0,valueOf=state=>state>>>16&0x7fff;
// How many particles an emitter makes at each of its calls: rate per tick, but never more than `max` alive
export function spawnCounts(spec,calls){
  const counts=[],lives=Math.ceil(spec.life/K);let alive=0;                   // a particle dies in the call that takes its life to 0
  for(let c=0;c<calls;c++){if(c>=lives)alive-=counts[c-lives];const n=Math.max(0,Math.min(spec.rate*K,(spec.max||1000)-alive));counts.push(n);alive+=n;}
  return counts;}
// The balls of the flesh scene at a speed of their own (RUN.balls steps a second): the same rules as in RandomRun, with the part of a step that belongs to one frame. They have their own random
// numbers for the places where they come back, so that everything else keeps the values of the original's run.
function pacedBalls(first,frames,speeds){
  let state=START,places=first;const rand=()=>valueOf(state=nextState(state)),part=RUN.balls*K/TICKS,all=[first];
  while(all.length<frames){places=places.map(([x,y,z],i)=>{y+=speeds[i]*part;if(y>=1000||y<=-1000){y=y>=1000?-1000:1000;x=rand()%400;z=rand()%400;}return [x,y,z];});all.push(places);}
  return all;}
export class RandomRun{
  // emitters: [{spec, draws (random numbers per particle), times: [[start,end] in seconds]}] in the order of their calls; balls: {start,end,speeds} of the flesh scene; table: sprite records
  constructor(events,table,emitters,balls){
    let state=START;const rand=()=>valueOf(state=nextState(state));
    this.states=[];                                                           // [frame] -> generator state when the frame starts
    this.sprites=new Map();                                                   // frame*64+sprite number -> {x,y,flicker}
    this.blur=new Map();this.shake=new Map();                                 // frame -> blur radius; frame -> generator state
    this.emitters=emitters.map(()=>[]);this.balls=[];                         // [emitter][frame of the emitter's scene] -> state; [frame of the scene] -> places of the balls
    const spans=emitters.map(e=>e.times.map(([a,b])=>[eventFrame(a,K),eventFrame(b,K)])),counts=emitters.map((e,i)=>spawnCounts(e.spec,spans[i].reduce((n,[a,b])=>n+(b-a)/K,0))),called=emitters.map(()=>0);
    const from=eventFrame(balls.start,K),to=eventFrame(balls.end,K);let places=null;
    const counters=events.filter(e=>e.fn===BLUR||e.fn===SHAKE).map(e=>({fn:e.fn,at:eventFrame(e.t,K),ticks:e.a}));
    for(let frame=1;frame<=FRAMES;frame++){
      const T=frame*K;this.states[frame]=state;
      if(places&&T<=to){                                                      // 0x23ac0
        places=places.map(([x,y,z],i)=>{y+=balls.speeds[i];if(y>=1000||y<=-1000){y=y>=1000?-1000:1000;x=rand()%400;z=rand()%400;}return [x,y,z];});this.balls.push(places);}
      emitters.forEach((e,i)=>{for(const [a,b] of spans[i])if(T>a&&T<=b){this.emitters[i][(T-spans[i][0][0])/K]=state;for(let n=counts[i][called[i]++]*e.draws;n>0;n--)rand();}});
      for(const n of layerAt(events,T,K).nodes){const r=table[n.id];if(n.mode==='show'&&r?.range){const x=rand()%r.range-r.range/2,y=rand()%r.range-r.range/2;this.sprites.set(frame*64+n.id,{x,y,flicker:rand()%256});}}   // 0x22cbe
      for(const c of counters)if(T>c.at){const left=c.ticks-(T-c.at)+(c.fn===BLUR?K:0);
        if(c.fn===BLUR&&left>4)this.blur.set(frame,rand()%(left>>2));          // 0x29947
        else if(c.fn===SHAKE&&left>0){this.shake.set(frame,state);for(let y=0;y<ROWS;y++)rand();}}   // 0x29888
      if(T===from){places=balls.speeds.map(()=>{const x=rand()%500-250;return [x,0,rand()%500-250];});this.balls.push(places);}     // 0x23814
    }
    if(RUN.balls)this.balls=pacedBalls(this.balls[0],this.balls.length,balls.speeds);
  }
}
