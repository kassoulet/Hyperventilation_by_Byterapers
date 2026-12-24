// scenes.js - scenes whose background and 2D layer follow the original's code. start/end: song time (s) of the script records that install and replace the callback.
import {lavaTunnel,swirl1,holeScene,swirl2,force} from '../scenes.js';
import {eventFrame} from './clock.js';
export const EXACT=[
  {name:'lava tunnel',start:30.0,end:44.11765,render(d,R,tick){lavaTunnel(d,R,tick);}},               // callback 0x23528
  {name:'photos',start:114.70588,end:128.49675,render(d,R,tick){holeScene(d,R,Math.ceil(tick/7));}},       // 0x20bc4
  {name:'swirl 1',start:128.49675,end:132.74307,render(d,R,tick){swirl1(d,R,tick);}},                   // 0x254a8 (the grid is exact, the morph.3ds object on it is not)
  {name:'swirl',start:132.74307,end:136.71366,render(d,R,tick){swirl2(d,R,(tick+1e-6)/70);}},             // 0x21f28
  {name:'halftone',start:136.71366,end:139.80189,render(d,R,tick){force(d,R,tick/70);}},                  // 0x25d80
  {name:'halftone 2',start:147.1916,end:149.94895,render(d,R,tick){force(d,R,tick/70);}},
];
// scene drawing the frame of tick T and the scene tick counter 0x10eb9c (reset by the installing record), or null
export function exactSceneAt(events,T,K){
  for(const S of EXACT){const from=eventFrame(S.start,K);if(T>from&&T<=eventFrame(S.end,K))return {render:S.render,local:T-from};}return null;}
