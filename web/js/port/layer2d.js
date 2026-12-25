// layer2d.js - the original's 2D layer (updater 0x22a48): sprites, photos and the screen fader, drawn over a finished 3D/tunnel frame. Integer pixel rules of the original blitters.
// Framebuffer pixels are 0xffBBGGRR; the demo's viewport is the 320x200 area starting at row VY.
import {W,VY,VH} from '../engine.js';
import {eventFrame,layerAt,photoAlpha,faderAlpha,chop,FRAME_TIME} from './clock.js';
import {add,mul} from './fp.js';
import {nextState,valueOf} from './random.js';
const sat=v=>v>255?255:v,floor0=v=>v<0?0:v;
const STAMP=1,LIGHT=2;  // sprite kinds: 1 opaque with a transparent colour, 2 added to (or subtracted from) the picture
const GREY=4,SUBTRACT=8;  // blitter flags (+0x18 of the sprite record); GREY: the 8-bit texel is the brightness itself, no palette (blue channel of the PNG)
// mix two pixels: (a*(255-k)>>8)+(b*k>>8) per channel, as the 256x256 table 0x15a218 gives it
function mix(p,q,k){const i=255-k;
  return 0xff000000|((((p>>16)&255)*i>>8)+(((q>>16)&255)*k>>8))<<16|((((p>>8)&255)*i>>8)+(((q>>8)&255)*k>>8))<<8|(((p&255)*i>>8)+((q&255)*k>>8));}
// full-viewport photo at constant opacity k (0x35e4c). A fade copies the photo when it is complete; a steady photo is always mixed, so white comes out as 254.
export function blendPhoto(fb,photo,k,steady=false){
  if(k<=0)return;for(let i=0,o=VY*W;i<W*VH;i++,o++)fb[o]=k>=255&&!steady?photo[i]|0xff000000:mix(fb[o],photo[i],k);}
// flat colour 0xRRGGBB at opacity k (0x35ebf, solid fill 0x35db5)
export function blendColour(fb,rgb,k){
  const c=0xff000000|((rgb&255)<<16)|(rgb&0xff00)|((rgb>>16)&255);for(let o=VY*W,e=o+W*VH;o<e;o++)fb[o]=k>=255?c:mix(fb[o],c,k);}
// one axis of the clipped rectangle (0x42738): from the centre and size to first pixel, pixel count, start and step in 16.16 texels. Texture span is (size-0.5) texels unless given, clip [-0.5,limit-0.5].
export function span(centre,size,limit,texels=size-0.5){
  const half=chop(size*0.5);let a=chop(centre-half),b=chop(centre+half),u0=0,u1=chop(texels*65536);const lo=-0.5,hi=limit-0.5;
  if(a>=hi||b<=lo)return null;
  if(a<lo){u0=chop(chop(chop(chop(lo-a)/chop(b-a))*chop(u1-u0))+u0);a=lo;}
  if(b>hi){u1=chop(chop(chop(chop(hi-a)/chop(b-a))*chop(u1-u0))+u0);b=hi;}
  const step=chop(chop(u1-u0)/chop(b-a)),A=Math.trunc(a*65536),B=Math.trunc(b*65536),first=(A+0xffff)>>16,sub=chop(((first<<16)-A)/65536);
  return {first,n:((B+0xffff)>>16)-first,u:Math.trunc(u0)+Math.trunc(chop(sub*step)),du:Math.trunc(step)};
}
// brightness table 0x149a18: 64 rows v*level>>6, followed in memory by the 32-row table v*level>>5. The level is not limited to 63, so an opacity flickering above 1.0 (up to 1.1)
// runs into the second table: the sprite goes out (level 64) or nearly out (65-70) for that frame.
const dim=(v,level)=>level<64?v*level>>6:v*(level-64)>>5;
// sprite of the given kind centred at (cx,cy) of the viewport (0x29b68 -> 0x42738 -> blitters 0x53a39, 0x53ecc, 0x53ff8, 0x53d6c)
export function drawSprite(fb,tex,cx,cy,kind,flags,alpha){
  const X=span(cx,tex.w,W),Y=span(cy,tex.h,VH);if(!X||!Y)return;const d=tex.d,level=Math.trunc(chop(alpha*64)),grey=flags&GREY;
  for(let j=0;j<Y.n;j++){const row=((Y.u+j*Y.du)>>16)*tex.w;let o=(VY+Y.first+j)*W+X.first;
    for(let i=0,u=X.u;i<X.n;i++,o++,u+=X.du){const s=d[row+(u>>16)];if(!(s&0xffffff))continue;const p=fb[o];
      if(kind===STAMP)fb[o]=s|0xff000000;
      else{const b=dim((s>>16)&255,level),r=grey?b:dim(s&255,level),g=grey?b:dim((s>>8)&255,level),k=flags&SUBTRACT?-1:1,f=k<0?floor0:sat;
        fb[o]=0xff000000|f(((p>>16)&255)+k*b)<<16|f(((p>>8)&255)+k*g)<<8|f((p&255)+k*r);}
    }}
}
// Feedback of the spikes room (0x1f4c0, sprite record 0x10ec40, blitter 0x53c15): a 320x200 picture added at half size and half brightness in the top left quarter.
// The blitter tests one 32-bit texel and draws the next (0x53cb4-0x53ccb). The top byte counts in the test: polygons leave 0 there, sprites 255, and this blitter the green of
// the pixel it drew before in the row, so black pixels are skipped or not depending on what drew them.
const halfRows=span(50,100,VH,VH-0.5);
// Rows of a picture that can still be seen when it is `depth` pictures back in the feedback: half of them each time
export const rowsSeen=[null];for(let d=1;d<=16;d++){const rows=new Uint8Array(VH),nearer=rowsSeen[d-1];for(let j=0;j<halfRows.n;j++)if(!nearer||nearer[halfRows.first+j])rows[(halfRows.u+j*halfRows.du)>>16]=1;rowsSeen.push(rows);}
export function addHalfPicture(fb,picture){
  const X=span(80,160,W,W-0.5),Y=halfRows;
  for(let j=0;j<Y.n;j++){const row=((Y.u+j*Y.du)>>16)*W;let o=(VY+Y.first+j)*W+X.first,top=0;
    for(let i=0,u=X.u;i<X.n;i++,o++,u+=X.du){
      if(!picture[row+(u>>16)])continue;const s=picture[row+(u+X.du>>16)],p=fb[o],g=sat(((p>>8)&255)+((s>>9)&127));
      fb[o]=top<<24|sat(((p>>16)&255)+((s>>17)&127))<<16|g<<8|sat((p&255)+((s>>1)&127));top=g;}
  }
}
// centre of a sprite record: -1 / -2 in a coordinate mean the left or top / right or bottom edge; whole numbers (0x22145)
const centre=(v,size,limit)=>v===-1?size>>1:v===-2?limit-(size>>1):v;
// Everything the updater draws at tick T. shake(id): the random numbers of this frame for a shaking sprite, {x,y (offset),flicker 0..255} (random.js)
export function drawLayer(fb,script,tex,T,K,shake){
  const {nodes,fader}=layerAt(script.events,T,K);
  for(const n of nodes){
    const rec=script.table[n.id],im=tex[rec.img.replace(/\.png$/i,'')];if(!im)continue;
    if(n.mode!=='show'||rec.kind>=0x10000){blendPhoto(fb,im.d,photoAlpha(n,rec.alpha),n.mode==='show');continue;}
    let x=centre(rec.x,im.w,W),y=centre(rec.y,im.h,VH),a=rec.alpha;
    for(let k=0;k<n.moves;k++)x=add(x,mul(n.speed,FRAME_TIME));                // 0x22d6a
    if(rec.range){const j=shake(n.id);x+=j.x;y+=j.y;a=mul(add(mul(j.flicker/256,0.2),0.9),a);}   // 0x22d35, every step rounded down to 24 bits
    drawSprite(fb,im,x,y,rec.kind,rec.flags,a);
  }
  const f=faderAlpha(fader);if(f)blendColour(fb,f.col,f.a);
}
// script.json's dump starts 0x10 bytes into the 36-byte records of 0x105dec, so image/x/y sit one record behind kind/alpha/flags/range: put each record back together (43 sprites)
export function spriteTable(dump){
  const out=[];for(let i=0;i<43;i++){const a=dump[i],b=dump[i+1]||{};out.push({img:a.img,x:a.x,y:a.y,kind:b.kind,alpha:b.alpha,flags:b.flags,range:b.v4});}return out;}
// Row shake of the flip (0x29858-0x298de): row y of the screen is copied from row y-count/2+rand()%count of the finished picture. state: generator state at that flip.
export function shakeRows(fb,count,state){
  const picture=fb.slice(VY*W,(VY+VH)*W),up=count>>1;
  for(let y=0;y<VH;y++){state=nextState(state);const from=Math.max(0,Math.min(VH-1,y-up+valueOf(state)%count));fb.set(picture.subarray(from*W,(from+1)*W),(VY+y)*W);}
}
// White flash of the flip routine (0x296fc): a value set to 255 by the scene change is multiplied by base^ticks before every flip and, while above 2, added to every channel with saturation (0x41daa).
const FLASHES=[[44.11765,0.96],[72.35294,0.8],[128.49675,0.96]];                                 // song time of the record that starts it, base
export function flipFlash(fb,T,K){
  for(const [t,base] of FLASHES){
    const n=T-eventFrame(t,K);if(n<=0||n>140)continue;const b=Math.fround(base);let v=255;
    for(let k=n;k>0;k-=K)v=chop(v*Math.pow(b,Math.min(k,K)));
    if(v<=2)continue;const a=Math.trunc(v);
    for(let o=VY*W,e=o+W*VH;o<e;o++){const p=fb[o];fb[o]=0xff000000|sat(((p>>16)&255)+a)<<16|sat(((p>>8)&255)+a)<<8|sat((p&255)+a);}
  }
}
