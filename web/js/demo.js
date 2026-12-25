// demo.js - the whole demo as a pure function of time: renderAt(t) (t = seconds of music, 0..~190) paints the picture of that moment into a canvas.
import {parse3DS} from './s3ds.js';
import {W,H,VY,VH,Raster,loadTex} from './engine.js';
import {sceneAt,randomRun} from './port/scenes.js';
import {EVENT_GRID,chop,shakeAt} from './port/clock.js';
import {drawLayer,shakeRows,addHalfPicture,rowsSeen,flipFlash,spriteTable} from './port/layer2d.js';
// LATE: see Demo.playEveryTick (0.2 s); frames of feedback that still show (each halves the light, so eight at most); frames of screens in screens prepared ahead (more is seldom visible); pictures remembered while playing; times painted at load, one per 3D scene
const LATE=14,FEEDBACK_DEPTH=8,SCREENS_DEPTH=11,PICTURES=24,WARM_UP=[1,45,60,73,83.1,93,100,102,130,141,144,160,175];
// Gaps between polygons show the picture of two frames before (Stage.render), and where that has a gap at the same pixel, the one before it. Counted over all frames: never in the 7-tick run, up to 7 deep at one tick per frame
const HOLES_DEPTH=EVENT_GRID===7?1:8;
// images used by the scenes themselves: materials of the 3DS files, grids, backdrops, sprites of flares and particles
const IMAGES='glow lens particle orionmos laatta doom forcemao forcemap forcemapidx seina plate lattia 0floor 0reuna pylvas seina2 rako 6 hissi keltanai moykymap moykyenv ruoho 0ikkuna marmori2 envgreen kuvio envi2 isomap metanain holemap0 holemap1 mulju00a mulju00b mulju00aidx mulju00bidx mefisidx forcemaoidx mefis metamap0 fil envplane blob blobidx mormap morenv morbump morbumpidx raita ball ballmid metaenv0 bumpidx'.split(' ');
// the original's load order (hooked on the object builder 0x2d261): the static uv/material arrays carry over from file to file (WRITEUP-asm.md 47)
const FILES=['morph','0room3','space2','piikit2','hallu','morph','morph2','meta1','dmoykk2','tvfin','ball2'];
const usesEarlier=S=>S.feedback||S.screens;
export class Demo{
  constructor(){this.pictures=new Map();this.deep=SCREENS_DEPTH;this.R=new Raster();this.tex={};this.sc3={};this.script=null;this.xm=null;this.cv=document.createElement('canvas');this.cv.width=W;this.cv.height=H;this.ctx=this.cv.getContext('2d');this.img=this.ctx.createImageData(W,H);this.u32=new Uint32Array(this.img.data.buffer);}
  async load(progress){
    const base='assets/';
    this.script=await (await fetch(base+'script.json')).json();
    // the original's sprite table starts one 36-byte record before 0x105dfc (script_dump.py's start): record 0 is lasit.png (photo, alpha 0.45, measured against the original), the dumped table is T[1..]
    this.script.sprites.unshift({id:-1,kind:65537,alpha:0.45,flags:0,v3:1,v4:0,img:'lasit.png',x:0,y:0});
    this.script.table=spriteTable(this.script.sprites);this.random=randomRun(this.script);
    this.xm=await (await fetch(base+'xm_times.json')).json();
    this.mc=await (await fetch(base+'mc.json')).json();   // marching-cubes triangle table of the original (0x109120)
    const names=new Set(IMAGES);
    for(const s of this.script.sprites)if(s.img)names.add(s.img.replace(/\.png$/i,''));
    const files=[...new Set(FILES)];let done=0;const total=names.size+files.length;
    await Promise.all([...names].map(async n=>{try{this.tex[n]=await loadTex(base+'img/'+n+'.png');}catch(e){console.log('missing texture',n);}done++;progress&&progress(done/total);}));
    const bufs={};await Promise.all(files.map(async n=>{bufs[n]=await (await fetch(base+'3ds/'+n+'.3ds')).arrayBuffer();done++;progress&&progress(done/total);}));
    for(const n of FILES){const sc=parse3DS(bufs[n]);this.sc3[n]??={sc};}
    for(const t of WARM_UP)this.renderAt(t);                                  // builds the meshes and textures of every 3D scene now, not in the first frame that shows it
    this.pictures.clear();
  }
  // position in the song: order * 64 + row
  songRow(t){const R=this.xm.rows;let lo=0,hi=R.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(R[m][2]<=t)lo=m;else hi=m-1;}return R[lo][0]*64+R[lo][1];}   // [0x10eb78]*64+[0x10eb80]
  // The picture of tick T=floor(70t). At 70 frames a second every tick is a frame of the run, at 10 (EVENT_GRID=7) every 7th
  // deep: how many frames back the screens reached when the chain of the picture was last painted in full
  renderAt(t){
    const K=EVENT_GRID;let T=Math.floor(t*70+1e-4);if(window.demoTest)T=3*K*Math.floor(T/(3*K));   // test mode shows page 0 of the original's three pages, drawn on every third frame
    if(Math.abs(T-this.shown)>2*EVENT_GRID)this.deep=0;this.shown=T;this.paint(T,0);
    const fb=this.R.fb;flipFlash(fb,T,EVENT_GRID);                          // flash and row shake are made while the picture is copied to the screen: the next frames do not see them
    const shake=shakeAt(this.script.events,T,EVENT_GRID);if(shake)shakeRows(fb,shake,this.random.shake.get(Math.ceil(T/EVENT_GRID)));
    for(let i=0;i<fb.length;i++)fb[i]|=0xff000000;   // the scenes use the top byte (see addHalfPicture)
    this.u32.set(fb);this.ctx.putImageData(this.img,0,0);
  }
  // For playing: like renderAt, but never paints a whole chain of earlier pictures in one go. A scene that uses the picture of 7 ticks before has seven separate chains, one per tick
  // modulo 7. After a seek only that of the first picture is there, so the ticks of the others are left out at first (the picture stands for a moment) while their chains are painted one
  // picture at a time in what is left of `budget` ms (`most` while ticks are left out). The same work paints ticks that the display skipped, which are needed 7 ticks later. Every picture shown is the one renderAt gives.
  play(t,budget,most){
    const start=performance.now(),now=Math.floor(t*70+1e-4);
    if(EVENT_GRID===1){this.playEveryTick(now);return;}
    let T=now;while(T>this.shown&&T>now-2*EVENT_GRID&&!this.ready(T))T--;
    if(T>this.shown||now<this.shown||now-this.shown>=2*EVENT_GRID)this.renderAt((T>this.shown?T:now)/70+1e-6);
    const until=start+(this.shown<now?most:budget);let step=0;do{const from=performance.now();if(!this.prepare(now))break;step=performance.now()-from;}while(performance.now()+step<until);
  }
  // For playing at one tick per frame, where there is a single chain: the ticks that the display skipped have to be painted as well. After a hiccup that would be up to ten pictures at once,
  // which makes the next refresh late in turn. So it goes on two ticks per refresh, a little late, until it has caught up; when it is more than LATE ticks behind it jumps.
  playEveryTick(now){
    if(now===this.shown)return;
    const next=this.shown+2,catchUp=now>next&&now-this.shown<=LATE&&!window.demoTest&&usesEarlier(sceneAt(this.script.events,now,1));
    this.renderAt((catchUp?next:now)/70+1e-6);}
  // The picture before tick T as far as it is prepared: {steps: pictures still to paint, next: the first of them, left: how many frames that one is before T}
  chain(T){
    const S=sceneAt(this.script.events,T,EVENT_GRID);if(!usesEarlier(S))return {steps:0};
    const depth=S.feedback?FEEDBACK_DEPTH:Math.min(this.deep+1,SCREENS_DEPTH);
    for(let back=1;back<=depth;back++){
      const tick=T-back*EVENT_GRID,P=this.pictures.get(tick);if(P&&P.left<=back)return {steps:back-1,left:back-1,next:tick+EVENT_GRID};
      if(!usesEarlier(sceneAt(this.script.events,tick,EVENT_GRID)))return {steps:back,left:0,next:tick};}   // the scene before: needs no earlier picture itself
    return {steps:depth,left:depth,next:T-depth*EVENT_GRID};
  }
  ready(T){return this.chain(T).steps===0;}
  // Paint one picture of the chain, among those of the next seven ticks, that is nearest to being ready; between equals the one in the middle of the longest time without a picture.
  // Returns false when all are ready
  prepare(now){
    const chains=[];for(let i=0;i<EVENT_GRID;i++)chains.push(this.chain(now+1+i));
    const alone=i=>{let d=0;while(d<EVENT_GRID&&chains[(i+d)%EVENT_GRID].steps&&chains[(i-d+EVENT_GRID)%EVENT_GRID].steps)d++;return d;};   // ticks to the nearest one that is ready
    let best=null,room=0;chains.forEach((c,i)=>{if(c.steps&&(!best||c.steps<best.steps||c.steps===best.steps&&alone(i)>room)){best=c;room=alone(i);}});
    if(!best)return false;
    const shown=this.R.fb.slice(),screens=sceneAt(this.script.events,best.next,EVENT_GRID).screens;
    this.paint(best.next,screens?0:best.left,null,best.left);this.R.fb.set(shown);return true;
  }
  // The finished picture of tick T. Two kinds of scene use the picture of the frame before (7 ticks), which uses the one before it, and so on: 'feedback' adds it at half size and
  // brightness, eight frames deep; 'screens' shows it on television sets, as deep as anything can be seen (Stage.fillScreens). depth: 0 for the picture on display, else the place in a
  // feedback chain. needed: null, or the pixels that are looked at, a flag each; the others may be wrong. left: for prepare(), its place in the chain; the screens then show what is there.
  paint(T,depth,needed=null,left=0){
    const S=sceneAt(this.script.events,T,EVENT_GRID),R=this.R;
    if(S.empty){const old=this.pictureAt(T-2*EVENT_GRID,depth);R.clear();R.fb.set(old,VY*W);this.keep(T,depth,null,left);return;}
    const before=S.feedback&&depth<FEEDBACK_DEPTH?this.pictureAt(T-EVENT_GRID,depth+1):null;
    R.clear();R.holes=0;R.under=null;R.rows=S.feedback?rowsSeen[depth]:null;this.lookBack(T,needed,left);S.render(this,R,S.local);
    if(R.holes&&depth<HOLES_DEPTH){const under=this.pictureAt(T-2*EVENT_GRID,depth+1);R.clear();R.under=under;S.render(this,R,S.local);}     // see Stage.render
    if(before)addHalfPicture(R.fb,before);
    this.draw2D(T);this.keep(T,depth,left&&S.screens?R.right:needed,S.screens&&!R.right?0:left);
  }
  // How the scene of tick T gets at the pixels `shown` of the frame before it: known() if it is remembered, earlier() paints it
  lookBack(T,needed,left){
    const R=this.R,before=T-EVENT_GRID;R.needed=needed;R.right=null;R.partial=left?()=>this.pictures.get(before):null;
    R.known=shown=>{const old=this.pictures.get(before);return old&&old.depth===0&&(!old.right||shown.every((s,i)=>!s||old.right[i]))?old.pixels:null;};
    R.earlier=shown=>{this.deep=Math.max(this.deep,(this.shown-before)/EVENT_GRID);this.paint(before,0,shown);return this.pictures.get(before).pixels;};
  }
  // Viewport pixels of an earlier frame: remembered from playing, or painted now (after a seek). A picture painted deep in the chain lacks its own oldest pictures and
  // the rows that nobody sees at that depth, so it only serves requests at least as deep.
  pictureAt(T,depth){
    const known=this.pictures.get(T);if(known&&known.depth<=depth&&!known.right)return known.pixels;
    this.paint(T,depth);return this.pictures.get(T).pixels;}
  // When the store is full, a picture goes that is no longer needed: first those of another part of the demo, then those whose follower (7 ticks later) is there, the farthest first.
  // (Dropping simply the farthest let the chains being prepared, which begin far back, push out each other.)
  // right: null, or a flag per pixel that is right; left: see chain()
  keep(T,depth,right=null,left=depth){
    const P=this.pictures;P.delete(T);
    if(P.size>=PICTURES){
      const spare=k=>{const far=Math.abs(k-this.shown);return far+(far>(SCREENS_DEPTH+2)*EVENT_GRID?2000000:P.has(k+EVENT_GRID)?1000000:0);};
      let out=null;for(const k of P.keys())if(out===null||spare(k)>spare(out))out=k;P.delete(out);}
    P.set(T,{depth,right,left,pixels:this.R.fb.slice(VY*W,(VY+VH)*W)});}
  // sprites, photos and fader, then the flip's beat blur (made in the buffer itself), at tick T
  draw2D(T){
    const frame=Math.ceil(T/EVENT_GRID);                                    // the frame of the reference run that has the same sprites
    drawLayer(this.R.fb,this.script,this.tex,T,EVENT_GRID,id=>this.random.sprites.get(frame*64+id));
    this.applyBlur(this.random.blur.get(frame)|0);
  }
  // 0x43d00 / 0x49bcd: horizontal box blur of every row of the 320x200 viewport, window [x-r, x+r] clipped at the borders and normalised by its size, per channel (truncated); the reciprocal of the size is a float rounded toward zero (computed, or from the table 0x16a218 near the borders); the radius is random per frame
  applyBlur(r){
    if(r<=0)return;const fb=this.R.fb,tmp=new Uint32Array(W);
    for(let y=0;y<VH;y++){const o=(VY+y)*W;
      for(let x=0;x<W;x++){const a=Math.max(0,x-r),b=Math.min(W-1,x+r),n=b-a+1;let sr=0,sg=0,sb=0;for(let k=a;k<=b;k++){const p=fb[o+k];sr+=p&255;sg+=(p>>8)&255;sb+=(p>>16)&255;}
        const w=chop(1/n);tmp[x]=0xff000000|((Math.trunc(chop(sb*w))&255)<<16)|((Math.trunc(chop(sg*w))&255)<<8)|(Math.trunc(chop(sr*w))&255);}
      for(let x=0;x<W;x++)fb[o+x]=tmp[x];}
  }
  dataURL(){return this.cv.toDataURL('image/png');}
}
