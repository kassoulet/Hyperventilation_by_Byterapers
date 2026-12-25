// scenes.js - scenes whose background and 2D layer follow the original's code. start/end: song time (s) of the script records that install and replace the callback.
import {lavaTunnel,swirl1,holeScene,swirl2,force} from '../scenes.js';
import {eventFrame,EVENT_GRID} from './clock.js';
import {Stage} from './stage.js';
const K=EVENT_GRID,stages={},stage=(d,file,look)=>stages[file]??=new Stage(d.sc3[file].sc,d.tex,look);
// Spikes room, piikit2.3ds (callback 0x1f45c): the 3DS frame is the number of ticks since its first installation, also when it comes back at 93.5 s. The previous frame matters for the lights only.
const SPIKES={start:82.94118,end:86.47059,again:93.52941},spikesFrom=eventFrame(SPIKES.start,K),spikesLast=eventFrame(SPIKES.end,K)-spikesFrom,spikesAgain=eventFrame(SPIKES.again,K)-spikesFrom;
const spikes=(d,R,camera,frame,previous)=>stage(d,'piikit2',{fog:0.9}).render(R,camera,frame,previous);
export const EXACT=[
  {name:'piikit',start:SPIKES.start,end:SPIKES.end,feedback:true,render(d,R,tick){spikes(d,R,'Camera01',tick,tick>K?tick-K:null);}},
  {name:'piikit2',start:SPIKES.again,end:100.58824,feedback:true,render(d,R,tick){spikes(d,R,'Camera03',tick+spikesAgain,tick>K?tick+spikesAgain-K:spikesLast);}},
  {name:'lava tunnel',start:30.0,end:44.11765,render(d,R,tick){lavaTunnel(d,R,tick);}},               // callback 0x23528
  {name:'photos',start:114.70588,end:128.49675,render(d,R,tick){holeScene(d,R,Math.ceil(tick/7));}},       // 0x20bc4
  {name:'swirl 1',start:128.49675,end:132.74307,render(d,R,tick){swirl1(d,R,tick);}},                   // 0x254a8 (the grid is exact, the morph.3ds object on it is not)
  {name:'swirl',start:132.74307,end:136.71366,render(d,R,tick){swirl2(d,R,(tick+1e-6)/70);}},             // 0x21f28
  {name:'halftone',start:136.71366,end:139.80189,render(d,R,tick){force(d,R,tick/70);}},                  // 0x25d80
  {name:'halftone 2',start:147.1916,end:149.94895,render(d,R,tick){force(d,R,tick/70);}},
];
// scene drawing the frame of tick T and the scene tick counter 0x10eb9c (reset by the installing record), or null
export function exactSceneAt(events,T,K){
  for(const S of EXACT){const from=eventFrame(S.start,K);if(T>from&&T<=eventFrame(S.end,K))return {render:S.render,feedback:S.feedback,local:T-from};}return null;}
