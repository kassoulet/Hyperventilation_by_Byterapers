// demo.js - the whole demo as a pure function of time: renderAt(t) (t = seconds of music, 0..~190) paints the picture of that moment into a canvas.
import {parse3DS} from './s3ds.js';
import {W,H,VY,VH,Raster,loadTex} from './engine.js';
import {sceneAt} from './port/scenes.js';
import {EVENT_GRID,chop,shakeAt} from './port/clock.js';
import {drawLayer,shakeRows,addHalfPicture,rowsSeen,flipFlash,spriteTable} from './port/layer2d.js';
// frames of feedback that still show (each halves the light, so eight at most); pictures remembered while playing; times painted at load, one per 3D scene
const FEEDBACK_DEPTH=8,PICTURES=24,WARM_UP=[1,45,60,73,83.1,93,100,102,130,141,144,160,175];
// images used by the scenes themselves: materials of the 3DS files, grids, backdrops, sprites of flares and particles
const IMAGES='glow lens particle orionmos laatta doom forcemao forcemap forcemapidx seina plate lattia 0floor 0reuna pylvas seina2 rako 6 hissi keltanai moykymap moykyenv ruoho 0ikkuna marmori2 envgreen kuvio envi2 isomap metanain holemap0 holemap1 mulju00a mulju00b mulju00aidx mulju00bidx mefisidx forcemaoidx mefis metamap0 fil envplane blob blobidx mormap morenv morbump morbumpidx raita ball ballmid metaenv0 bumpidx'.split(' ');
// the original's load order (hooked on the object builder 0x2d261): the static uv/material arrays carry over from file to file (WRITEUP-asm.md 47)
const FILES=['morph','0room3','space2','piikit2','hallu','morph','morph2','meta1','dmoykk2','tvfin','ball2'];
const usesEarlier=S=>S.feedback||S.screens;
export class Demo{
  constructor(){this.pictures=new Map();this.R=new Raster();this.tex={};this.sc3={};this.script=null;this.xm=null;this.cv=document.createElement('canvas');this.cv.width=W;this.cv.height=H;this.ctx=this.cv.getContext('2d');this.img=this.ctx.createImageData(W,H);this.u32=new Uint32Array(this.img.data.buffer);}
  async load(progress){
    const base='assets/';
    this.script=await (await fetch(base+'script.json')).json();
    // the original's sprite table starts one 36-byte record before 0x105dfc (script_dump.py's start): record 0 is lasit.png (photo, alpha 0.45, measured against the original), the dumped table is T[1..]
    this.script.sprites.unshift({id:-1,kind:65537,alpha:0.45,flags:0,v3:1,v4:0,img:'lasit.png',x:0,y:0});
    this.script.table=spriteTable(this.script.sprites);
    this.xm=await (await fetch(base+'xm_times.json')).json();
    this.isoballs=await (await fetch(base+'isoballs.json')).json();
    this.mc=await (await fetch(base+'mc.json')).json();   // marching-cubes triangle table of the original (0x109120)
    this.pseeds=await (await fetch(base+'pseeds.json')).json();   // random generator state at every particle emitter call of the reference run
    this.pseeds.flesh=await (await fetch(base+'pseeds_flesh.json')).json();this.pseeds.tv=await (await fetch(base+'pseeds_tv.json')).json();
    this.jit=new Map((await (await fetch(base+'jitter.json')).json()).map(r=>[r[0]*64+r[1],r]));   // per call (tick/7) and sprite slot: centre (x,y) and rand()%256 of the timed-effect updater 0x22c46-0x22dc3 (jitter rand()%range-range/2 on x and y, alpha flicker 0.9+0.2*r/256), from the emulator
    this.blur=await (await fetch(base+'blur.json')).json();   // radius of the horizontal box blur the original's flip routine applies on the beat (0x43d00), per call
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
  // The picture of tick T=floor(70t); every 7th tick is a frame of the reference run
  renderAt(t){
    const K=EVENT_GRID;let T=Math.floor(t*70+1e-4);if(window.demoTest)T=21*Math.floor(T/21);   // test mode shows page 0 of the original's three pages, drawn on every third frame
    const last=this.shown;this.shown=T;this.paint(T,0);
    const fb=this.R.fb,shake=shakeAt(this.script.events,T,EVENT_GRID);if(shake)shakeRows(fb,shake.count,this.pseeds.shake[shake.flip]);
    for(let i=0;i<fb.length;i++)fb[i]|=0xff000000;   // the scenes use the top byte (see addHalfPicture)
    this.u32.set(fb);this.ctx.putImageData(this.img,0,0);this.fillGap(last,T);
  }
  // A display slower than 70 Hz skips some ticks, but the picture of a skipped tick is needed 7 ticks later by the feedback. Painting it right away, from the picture before it that is
  // still there, costs one picture; left out, the missing ones add up and a later frame has to paint the whole chain. Changes nothing that is shown.
  fillGap(last,T){
    if(!(T-last>1&&T-last<=EVENT_GRID)||!usesEarlier(sceneAt(this.script.events,T,EVENT_GRID)))return;
    for(let skipped=T-1;skipped>last;skipped--)if(!this.pictures.has(skipped)&&this.pictures.has(skipped-EVENT_GRID)){
      const shown=this.R.fb.slice();this.paint(skipped,1);this.R.fb.set(shown);return;}
  }
  // The finished picture of tick T. Two kinds of scene use the picture of the frame before (7 ticks), which uses the one before it, and so on: 'feedback' adds it at half size and
  // brightness, eight frames deep; 'screens' shows it on television sets, as deep as anything can be seen (Stage.fillScreens). depth: 0 for the picture on display, else the place in a
  // feedback chain. needed: null, or the pixels that are looked at, a flag each; the others may be wrong.
  paint(T,depth,needed=null){
    const S=sceneAt(this.script.events,T,EVENT_GRID),R=this.R;
    if(S.empty){const old=this.pictureAt(T-2*EVENT_GRID,depth);R.clear();R.fb.set(old,VY*W);this.keep(T,depth);return;}
    const before=S.feedback&&depth<FEEDBACK_DEPTH?this.pictureAt(T-EVENT_GRID,depth+1):null;
    R.clear();R.holes=0;R.under=null;R.rows=S.feedback?rowsSeen[depth]:null;this.lookBack(T,needed);S.render(this,R,S.local);
    if(R.holes&&!depth){const under=this.pictureAt(T-2*EVENT_GRID,1);R.clear();R.under=under;S.render(this,R,S.local);}     // see Stage.render
    if(before)addHalfPicture(R.fb,before);
    this.draw2D(T);this.keep(T,depth,needed);
  }
  // How the scene of tick T gets at the pixels `shown` of the frame before it: known() if it is remembered, earlier() paints it
  lookBack(T,needed){
    const R=this.R,before=T-EVENT_GRID;R.needed=needed;
    R.known=shown=>{const old=this.pictures.get(before);return old&&old.depth===0&&(!old.needed||shown.every((s,i)=>!s||old.needed[i]))?old.pixels:null;};
    R.earlier=shown=>{this.paint(before,0,shown);return this.pictures.get(before).pixels;};
  }
  // Viewport pixels of an earlier frame: remembered from playing, or painted now (after a seek). A picture painted deep in the chain lacks its own oldest pictures and
  // the rows that nobody sees at that depth, so it only serves requests at least as deep.
  pictureAt(T,depth){
    const known=this.pictures.get(T);if(known&&known.depth<=depth&&!known.needed)return known.pixels;
    this.paint(T,depth);return this.pictures.get(T).pixels;}
  // When the store is full, the picture farthest in time from the frame on screen goes. (Dropping the oldest one instead let the chain painted after a seek, eight pictures per tick,
  // push out the pictures the next ticks needed, so every frame painted a whole chain again.)
  keep(T,depth,needed=null){
    const P=this.pictures;P.delete(T);
    if(P.size>=PICTURES){let far=null;for(const k of P.keys())if(far===null||Math.abs(k-this.shown)>Math.abs(far-this.shown))far=k;P.delete(far);}
    P.set(T,{depth,needed,pixels:this.R.fb.slice(VY*W,(VY+VH)*W)});}
  // sprites, photos and fader, then the flip's beat blur, at tick T
  draw2D(T){
    drawLayer(this.R.fb,this.script,this.tex,T,EVENT_GRID,id=>{const j=this.jit.get(Math.floor(T/7)*64+id);return j?{x:j[2],y:j[3],flicker:j[4]}:null;});
    this.applyBlur(Math.floor(T/7)/10);flipFlash(this.R.fb,T,EVENT_GRID);
  }
  // 0x43d00 / 0x49bcd: horizontal box blur of every row of the 320x200 viewport, window [x-r, x+r] clipped at the borders and normalised by its size, per channel (truncated); the reciprocal of the size is a float rounded toward zero (computed, or from the table 0x16a218 near the borders); the radius is random per call
  applyBlur(t){
    const B=this.blur;if(!B)return;let lo=0,hi=B.length;while(lo<hi){const m=(lo+hi)>>1;if(B[m][0]<t-1e-4)lo=m+1;else hi=m;}
    const rec=B[lo];if(!rec||rec[0]-t>=0.1-1e-6||rec[1]<=0)return;const r=rec[1],fb=this.R.fb,tmp=new Uint32Array(W);
    for(let y=0;y<VH;y++){const o=(VY+y)*W;
      for(let x=0;x<W;x++){const a=Math.max(0,x-r),b=Math.min(W-1,x+r),n=b-a+1;let sr=0,sg=0,sb=0;for(let k=a;k<=b;k++){const p=fb[o+k];sr+=p&255;sg+=(p>>8)&255;sb+=(p>>16)&255;}
        const w=chop(1/n);tmp[x]=0xff000000|((Math.trunc(chop(sb*w))&255)<<16)|((Math.trunc(chop(sg*w))&255)<<8)|(Math.trunc(chop(sr*w))&255);}
      for(let x=0;x<W;x++)fb[o+x]=tmp[x];}
  }
  dataURL(){return this.cv.toDataURL('image/png');}
}
