// scenes.js - scenes whose background and 2D layer follow the original's code. start/end: song time (s) of the script records that install and replace the callback.
import {lavaTunnel,swirl1,morphBG,holeScene,swirl2,force} from './grids.js';
import {chop,eventFrame,fovFactor,EVENT_GRID} from './clock.js';
import {evalTrack,lookAt} from './scene3d.js';
import {Stage} from './stage.js';
import {IsoSurface} from './isosurface.js';
import {add,sub,mul} from './fp.js';
import {RandomRun} from './random.js';
import {Emitter,drawParticles,SPARKS,DUST,FOUNTAIN,CONFETTI} from './particles.js';
const K=EVENT_GRID,stages={},stage=(d,file,look)=>stages[file]??=new Stage(d.sc3[file]?.sc,d.tex,look);
// Spikes room, piikit2.3ds (callback 0x1f45c): the 3DS frame is the number of ticks since its first installation, also when it comes back at 93.5 s. The previous frame matters for the lights only.
const SPIKES={start:82.94118,end:86.47059,again:93.52941},spikesFrom=eventFrame(SPIKES.start,K),spikesLast=eventFrame(SPIKES.end,K)-spikesFrom,spikesAgain=eventFrame(SPIKES.again,K)-spikesFrom;
const dust=d=>d.dust??=new Emitter(DUST,d.random.emitters[3],(j,rand)=>{const x=rand()%1000-500;return [x,-1000,rand()%1000-500];});
const spikes=(d,R,camera,frame,previous)=>stage(d,'piikit2',{fog:0.9}).render(R,camera,frame,previous,engine=>drawParticles(engine,dust(d),Math.floor(frame/K),d.tex.particle));
// The hallu room (callback 0x1e7d8): 3DS frame = trunc(1.2 * ticks since its first installation), where the constant is a little under 1.2 and a whole product falls to the frame before; also after the break for the spikes room. Three lights carry spark emitters.
const HALLU={start:72.35294,end:SPIKES.start,again:SPIKES.end,last:SPIKES.again},halluFrom=eventFrame(HALLU.start,K),halluLast=eventFrame(HALLU.end,K)-halluFrom,halluAgain=eventFrame(HALLU.again,K)-halluFrom;
const halluFrame=tick=>Math.max(0,Math.ceil(tick*6/5)-1),SPARK_LIGHT='particle0';
function sparks(d,scene){return d.sparks??=[0,1,2].map(e=>{const L=scene.lights.find(l=>l.name===SPARK_LIGHT+e);return new Emitter(SPARKS,d.random.emitters[e],j=>[...evalTrack(L.pos,halluFrame(j*K))]);});}
function hallu(d,R,tick,previous){
  const zoom=fovFactor(d.script.events,tick+halluFrom,K);
  const S=stage(d,'hallu',{fog:1,lights:{[SPARK_LIGHT]:{mult:5,flare:4}}});
  S.render(R,'Camera01',halluFrame(tick),previous===null?null:halluFrame(previous),engine=>{for(const e of sparks(d,S.scene))drawParticles(engine,e,Math.floor(tick/K),d.tex.particle);},zoom);}
// The room (callback 0x1f040): 3DS frame as in the hallu room, purple haze
function room(d,R,tick){stage(d,'0room3',{fog:0,uncleared:true,haze:[0x612b44,0.1,1]}).render(R,'Camera01',halluFrame(tick),tick>K?halluFrame(tick-K):null);}
// The blob (callback 0x24bac): 3DS frame = scene tick + 100, over a photo, with the beat zoom
const BLOB_START=58.01471,BLOB_GONE=72.29779,blobFrom=eventFrame(BLOB_START,K);
const blob=(d,R,tick)=>stage(d,'dmoykk2',{fog:0,backdrop:'keltanai'}).render(R,'Camera01',tick+100,tick>K?tick+100-K:null,null,fovFactor(d.script.events,tick+blobFrom,K));
// The metaballs (callback 0x24578): five soft balls on circles around the place of the object 'meta' of meta1.3ds, over a photo. Ten 3DS frames per pattern row since row 0x740.
// The angles are in 1/1024 turns and advance with the timer (0x24698).
const META_START=100.58824,metaFrom=eventFrame(META_START,K),META_ROW=0x740;
const META_TURNS=[[1,1,1],[4,-4,-4],[-2,-3,-3],[3,4,4],[5,-2,-2]],angle=n=>mul((n&1023)*Math.PI,1/512);
function metaBalls(half,tick){
  const reach=mul(half,0.4);
  return META_TURNS.map(turns=>{const [a,b,c]=turns.map(k=>k*tick&1023);return [chop(Math.sin(angle(a+b+c))*reach),chop(Math.cos(angle(a+c))*reach),chop(Math.sin(angle(b-(c>>1)))*reach)];});
}
function metaballs(d,R,tick){
  const T=metaFrom+tick,S=stage(d,'meta1',{fog:0,backdrop:'metanain',surface(scene,stage){
    const surface=new IsoSurface(16,45,d.mc,false,stage.material({map:'isomap',refl:'envi2',unlit:true},stage.load)),place=scene.meshes.meta;
    return frame=>{surface.sample(metaBalls(surface.half,stage.tick));return {mesh:surface.build(),at:evalTrack(place.pos,frame)};};}});
  S.tick=tick;S.render(R,'Camera01',(d.songRow((T-K)/70)-META_ROW)*10,null,null,fovFactor(d.script.events,T,K));}
// The television sets (callback 0x215b8), tvfin.3ds: the screens show the picture of the frame before. Particles start 15 units above, below, left and right of the camera and fly the way it looks (0x21670).
const TV_START=157.77983;
function tv(d,R,tick){
  const S=stage(d,'tvfin',{fog:1,screens:true}),camera=call=>S.scene.camera('Camera01',call*K);
  const confetti=d.confetti??=new Emitter(CONFETTI,d.random.emitters[4],
    (call,rand,i)=>{const {view,pos}=camera(call),axis=i&2?0:3,move=i&1?add:sub;return [0,1,2].map(k=>move(pos[k],mul(view[axis+k],15)));},
    (call,rand)=>{const {view}=camera(call),v=[0,1,2].map(k=>add(mul(rand()%256,1/512),add(view[6+k],-0.25))),speed=add(mul(rand()%1000,0.04),1);return v.map(c=>mul(c,speed));});
  S.render(R,'Camera01',tick,tick>K?tick-K:null,engine=>drawParticles(engine,confetti,Math.floor(tick/K),d.tex.particle));}
// The flesh (callback 0x239bc): ten balls rise and fall at their own speeds and come back at a random place (random.js), with a fountain of sparks
const BALL_SPEEDS=[40,-20,-40,134,40,-35,50,57,-90,68];                    // per frame
const FLESH_START=171.89748,FLESH_END=185.79454,FLESH_FOV=mul(chop(78*Math.PI),1/180);
const fleshCamera=lookAt([0,0,-1000],[2,2,0],0,FLESH_FOV,5000);
function flesh(d,R,tick){
  const S=stage(d,'flesh',{fog:0,surface(scene,stage){
    const surface=new IsoSurface(16,100,d.mc,true,stage.material({map:'metamap0',refl:'metaenv0',bump:'bump',unlit:true},stage.load));
    return ()=>{surface.sample(d.random.balls[Math.floor(stage.tick/K)]);return {mesh:surface.build(),at:[0,0,0]};};}});
  S.tick=tick;const sparks=d.fountain??=new Emitter(FOUNTAIN,d.random.emitters[5],()=>[0,0,0]);
  S.render(R,fleshCamera,0,null,engine=>drawParticles(engine,sparks,Math.floor(tick/K),d.tex.particle));}
// The balls (callback 0x24f08): the camera follows the music, 12.5 3DS frames per pattern row since row 0x106608. The row is the one
// playing when the picture is drawn, one frame (7 ticks) before it is shown.
const BALLS_ROW=2495,ballsFrame=(d,T)=>Math.trunc(12.5*(d.songRow((T-K)/70)-BALLS_ROW));
const balls=start=>(d,R,tick)=>{const T=eventFrame(start,K)+tick;stage(d,'ball2',{fog:0,backdrop:'raita'}).render(R,'Camera01',ballsFrame(d,T),tick>K?ballsFrame(d,T-K):null);};
// First swirl (callback 0x254a8): the shaded grid, then the object of morph.3ds over it, 3DS frame = scene tick
function gridAndObject(d,R,tick){swirl1(d,R,tick);stage(d,'morph',{fog:0,over:true}).render(R,'Camera01',tick,tick>K?tick-K:null);}
// Last swirl (callback 0x25ac8): its own grid, and morph2.3ds in the same way
function gridAndObject2(d,R,tick){morphBG(d,R,tick);stage(d,'morph2',{fog:0,over:true}).render(R,'Camera01',tick,tick>K?tick-K:null);}
// gone: a record removes the scene's object at that time, before the next scene is installed. Nothing is drawn then, so the buffer still has its picture of two frames before
// feedback, screens: the picture of the frame before is used, see Demo.paint
const SCENES=[
  {name:'space',start:0,end:30,render(d,R,tick){stage(d,'space2',{fog:0,uncleared:true}).render(R,'Camera01',tick,tick>K?tick-K:null);}},      // 0x20f68
  {name:'hallu',start:HALLU.start,end:HALLU.end,render(d,R,tick){hallu(d,R,tick,tick>K?tick-K:null);}},
  {name:'hallu2',start:HALLU.again,end:HALLU.last,render(d,R,tick){hallu(d,R,tick+halluAgain,tick>K?tick+halluAgain-K:halluLast);}},
  {name:'piikit',start:SPIKES.start,end:SPIKES.end,feedback:true,render(d,R,tick){spikes(d,R,'Camera01',tick,tick>K?tick-K:null);}},
  {name:'piikit2',start:SPIKES.again,end:100.58824,feedback:true,render(d,R,tick){spikes(d,R,'Camera03',tick+spikesAgain,tick>K?tick+spikesAgain-K:spikesLast);}},
  {name:'room',start:44.11765,end:58.01471,render:room},                                                  // also behind the portrait photo
  {name:'blob',start:BLOB_START,end:HALLU.start,render:blob,gone:BLOB_GONE},
  {name:'lava tunnel',start:30.0,end:44.11765,render(d,R,tick){lavaTunnel(d,R,tick);}},               // callback 0x23528
  {name:'photos',start:114.70588,end:128.49675,render(d,R,tick){holeScene(d,R,Math.ceil(tick/K));}},       // 0x20bc4
  {name:'swirl 1',start:128.49675,end:132.74307,render:gridAndObject},
  {name:'swirl',start:132.74307,end:136.71366,render(d,R,tick){swirl2(d,R,(tick+1e-6)/70);}},             // 0x21f28
  {name:'halftone',start:136.71366,end:139.80189,render(d,R,tick){force(d,R,tick/70);}},                  // 0x25d80
  {name:'swirl 3',start:139.80189,end:143.66219,render:gridAndObject2},
  {name:'metaballs',start:META_START,end:114.70588,render:metaballs},
  {name:'tv',start:TV_START,end:FLESH_START,screens:true,render:tv},
  {name:'flesh',start:FLESH_START,end:FLESH_END,render:flesh},
  {name:'end',start:FLESH_END,end:1000,render(d,R){R.fb.fill(0xffffffff);}},                             // after the script's last record; not in the reference run
  {name:'balls',start:143.66219,end:147.1916,render:balls(143.66219)},
  {name:'balls 2',start:149.94895,end:157.77983,render:balls(149.94895)},
  {name:'halftone 2',start:147.1916,end:149.94895,render(d,R,tick){force(d,R,tick/70);}},
];
// The scene drawing the frame of tick T, with the scene tick counter 0x10eb9c (reset by the installing record)
export function sceneAt(events,T,K){
  if(T<=eventFrame(0,K))return {render(){},local:0};                                            // no scene installed yet: black
  for(const S of SCENES){const from=eventFrame(S.start,K),to=eventFrame(S.end,K);if(T>from&&T<=to)return {render:S.render,feedback:S.feedback,screens:S.screens,empty:T>eventFrame(S.gone,K),local:T-from};}}
// Starting times for the player's arrow keys and the test reports
export const CHAPTERS=[['space',0],['lava tunnel',30.1],['room',44.3],['portrait',51.1],['blob',58.2],['hallu',72.55],['piikit',83.1],['hallu2',86.6],['piikit2',93.7],['metaballs',100.7],['photos',114.9],['swirl',128.6],['balls',143.8],['tv',157.8],['flesh',172.0],['end',185.8]].map(([name,t])=>({name,t}));
// Everything that draws random numbers (random.js), in the order of the calls within a frame. draws: random numbers per particle
const SPARK_CALLS={spec:SPARKS,draws:8,times:[[HALLU.start,HALLU.end],[HALLU.again,HALLU.last]]};
export const randomRun=script=>new RandomRun(script.events,script.table,[SPARK_CALLS,SPARK_CALLS,SPARK_CALLS,
  {spec:DUST,draws:10,times:[[SPIKES.start,SPIKES.end],[SPIKES.again,META_START]]},{spec:CONFETTI,draws:8,times:[[TV_START,FLESH_START]]},{spec:FOUNTAIN,draws:7,times:[[FLESH_START,FLESH_END]]}],
  {start:FLESH_START,end:FLESH_END,speeds:BALL_SPEEDS});
export const chapterAt=t=>CHAPTERS.findLastIndex(c=>c.t<=t);
