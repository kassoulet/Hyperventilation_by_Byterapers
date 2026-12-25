// clock.js - the original's frame clock, script timing and sprite list as pure functions of the frame.
// Main loop 0x1d56a: wait for the 70 Hz tick counter to move, call the scene's render callback, then run the script records whose song position has been reached.
// T = tick counter while a frame renders, K = ticks since the previous frame (1 on a machine that keeps up with the timer, 7 in the emulator's reference run).
// A script record at song time e.t is executed after the render of the first frame whose *previous* poll of the player has reached it: T-K >= 70*e.t. Every timer it starts reads
// T-that frame at the next renders, so the whole 2D state is a function of (T,K) and seeking needs no replay.
// The port uses K=EVENT_GRID=7 for the script (records take effect at the ticks of the emulator's reference run, up to 6 ticks = 86 ms later than on a machine that draws every tick) and any T for the drawing:
// it moves at the display's rate, and on every 7th tick it is the reference run's frame.
// globalThis.demoRun={step,seed}: another run of the original, for tools/portcmp.mjs only
export const TICKS=70,EVENT_GRID=globalThis.demoRun?.step??7;
export const eventFrame=(t,K)=>K*Math.ceil((t*TICKS+K)/K-1e-6);          // tick of the frame that executes a record at song time t
const SPRITE_FN=0x222c4;                                                    // script records that call the sprite command switch
const START=1,STOP=2,TO_FRONT=3,FADE_IN=4,FADE_OUT=5,FADE_TO=6,FLASH=7,FADER_OFF=8,SPEED=13;
// x87 at 24-bit precision, round toward zero (control word 0x1c7f): the nearest float, or the one before it when that is too big. r*BELOW lies between r and the next float
// toward zero, nearer to that one (exactly on it for powers of two), so rounding gives it.
const BELOW=1-2**-24;
export function chop(x){const r=Math.fround(x);return Math.abs(r)>Math.abs(x)?Math.fround(r*BELOW):r;}
export const FRAME_TIME=chop(EVENT_GRID*(1/70));                         // [0x149944] seconds per frame
// Sprite nodes in drawing order (list 0x12c35c) and the screen fader, as the frame rendered at tick T sees them.
// node: {id, age: ticks since its last command, dur: fade length, mode: 'show' | 'in' | 'out', speed to the right, moves: number of frames it has moved for}
export function layerAt(events,T,K){
  const nodes=[];let fader={mode:0,age:0,dur:1,col:0};
  for(const e of events){
    if(e.type!==3||e.fn!==SPRITE_FN)continue;const at=eventFrame(e.t,K);if(at>=T)break;
    const i=nodes.findIndex(n=>n.id===e.b),n=nodes[i];
    if(e.a===START)nodes.push({id:e.b,at,dur:0,mode:'show',speed:0,moves:0});
    else if(e.a===STOP){if(n)nodes.splice(i,1);}
    else if(e.a===TO_FRONT){if(n){nodes.splice(i,1);nodes.push(n);}}
    else if((e.a===FADE_IN||e.a===FADE_OUT)&&n){n.at=at;n.dur=e.c;n.mode=e.a===FADE_IN?'in':'out';}
    else if(e.a===SPEED){if(n){n.speed=e.c;n.moving=at;}}                          // pixels per second
    else if(e.a===FADE_TO||e.a===FLASH)fader={mode:e.a,at,dur:e.c,col:e.b};
    else if(e.a===FADER_OFF)fader={mode:0,at,dur:fader.dur,col:fader.col};
  }
  for(const n of nodes){n.age=T-n.at;if(n.speed)n.moves=Math.floor((T-n.moving)/K);}fader.age=T-fader.at;return {nodes,fader};
}
// photo opacity 0..255 (fade in 0x22fa8, fade out 0x23070, steady 0x22f64 = trunc(255.5*alpha) of the table); fistp truncates
export function photoAlpha(n,alpha){
  const a=Math.fround(alpha);
  if(n.mode==='in')return n.age>n.dur?Math.trunc(chop(a*255.5)):Math.trunc(chop(chop(chop(a*255.5)*n.age)/n.dur));
  if(n.mode==='out')return Math.trunc(chop(chop(255.5-(n.age>n.dur?255.5:chop(chop(n.age*255.5)/n.dur)))*a));
  return Math.trunc(chop(a*255.5));
}
// Screen fader (end of 0x22a48): returns {col,a} with a = opacity 0..255 of the flat colour, or null when nothing is drawn.
export function faderAlpha(f){
  if(f.mode!==FADE_TO&&f.mode!==FLASH)return null;
  const q=Math.trunc(chop((f.age>f.dur?1:chop(f.age/f.dur))*255.5)),a=f.mode===FLASH?q:255-q;                  // a = what is left of the picture
  return a===255?null:{col:f.col,a:255-a};
}

// Row shake (counter +0x20 of the screen object, record 0x1e260): the counter is set to the record's argument and each flip takes the ticks off before using it. Returns the counter, or 0.
const SHAKE=0x1e260;
export function shakeAt(events,T,K){
  for(const e of events){if(e.fn!==SHAKE)continue;const age=T-eventFrame(e.t,K);if(age>0&&age<e.a)return e.a-age;}
  return 0;}

// Beat zoom (counter +0x18, 0x29793): the same kind of counter, set by records 0x1e210 while 0x1e248 is in force (0x1e254 ends that). The flip turns it into a factor for the field of
// view, 1-(counter/10)^2*0.004, that the next frame's camera uses.
const KICK=0x1e210,KICKS_ON=0x1e248,KICKS_OFF=0x1e254;
export function fovFactor(events,T,K){
  let on=false,count=0;
  for(const e of events){
    if(e.fn!==KICK&&e.fn!==KICKS_ON&&e.fn!==KICKS_OFF)continue;const at=eventFrame(e.t,K);if(at>=T-K)break;
    if(e.fn===KICKS_ON)on=true;else if(e.fn===KICKS_OFF)on=false;else if(on)count=e.a-(T-K-at);
  }
  if(count<=0||count>=140)return 1;const x=chop(count*0.1);return chop(1-chop(chop(chop(x*x)*0.005)*0.8));
}
