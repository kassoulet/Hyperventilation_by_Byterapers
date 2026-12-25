// flares.js - lens flares of the 3D scenes (0x31180): a glow sprite at every flagged light that is not hidden, and ten lens ghosts along the line through the picture's centre when the glow is large.
// Drawn into the 320x200 picture of raster3d.js (0xRRGGBB, top byte 255 where a sprite was drawn) with its depth buffer. Rounding as the original's x87 (fp.js).
import {add,sub,mul,div} from './fp.js';
import {transform} from './geometry.js';
import {span} from './layer2d.js';
import {chop} from './clock.js';
const GLOW=1,GHOST_MIN=10,MAX_SIZE=512,CARRY=2**32,f=Math.fround;
// red, green, blue (x light/255), size, position on the line (0 = centre, 1 = the light mirrored) (0x106b08)
const GHOSTS=[[35,10,53,20,3.1],[18,22,53,16,1.9],[52,2,10,24,1.3],[12,50,10,12,0.7],[3,24,27,14,0.34],[33,24,47,32,-0.2],[20,50,10,16,-0.35],[50,3,26,20,-0.9],[5,21,40,28,-1.5],[35,11,20,48,-2.3]].map(g=>g.map(f));
// The inner loop keeps the column's fraction in the top half of a register that it loads with the whole 16.16 start value (0x535e6): the fraction starts as the column number.
// The 8-bit texel is used as the brightness; it equals the blue channel of the PNG.
// additive sprite stretched to w x h around (cx,cy): grey image x colour (0x53563), or with flat the colour wherever the image is not black (0x536a0)
export function addSprite(pic,image,cx,cy,w,h,[r,g,b],flat){
  const size=sub(image.w,0.2),X=span(cx,w,pic.w,size),Y=span(cy,h,pic.h,size);if(!X||!Y)return;const {fb}=pic,mask=image.w-1;r=flat?r&255:(r&255)>>2;g=flat?g&255:(g&255)>>2;b=flat?b&255:(b&255)>>2;
  for(let j=0;j<Y.n;j++){
    const row=((Y.u+j*Y.du)>>16&mask)*image.w;let o=(Y.first+j)*pic.w+X.first,column=X.u>>16&mask,fraction=X.u>>>0;
    for(let i=0;i<X.n;i++,o++){
      const s=image.d[row+column]>>16&255;fraction+=(X.du&0xffff)*65536;column=column+(X.du>>16)+(fraction>=CARRY?1:0)&mask;if(fraction>=CARRY)fraction-=CARRY;
      if(!s)continue;const p=fb[o];
      fb[o]=0xff000000|Math.min(255,(p>>16&255)+(flat?r:s*r>>5))<<16|Math.min(255,(p>>8&255)+(flat?g:s*g>>5))<<8|Math.min(255,(p&255)+(flat?b:s*b>>5));
    }
  }
}
// Is the point (screen position, view depth) on the picture and nearer than what its pixel shows (0x2b6a8)? The original reads the 16-bit depth as a signed number and compares it
// unsigned, so any pixel in the far half of the depth range (0x8000 and up) counts as empty.
export function inSight({raster,lens},sx,sy,z){
  const x=Math.trunc(sx),y=Math.trunc(sy);if(x<0||y<0||x>=raster.w||y>=raster.h)return false;
  const d=raster.zb[y*raster.w+x];return d>=0x8000||d>Math.trunc(mul(z,lens.depthScale))>>>6;}
// lights: [{pos,r,g,b,flare (flag bits, 0 = none),glow (radius of the glow),mult,pulse (0..1)}], newest first; images: {glow,lens}
export function drawFlares(engine,lights,images){
  const {camera,lens,raster}=engine;
  for(const L of lights){
    if(!L.flare)continue;const p=transform(camera.view,L.pos),x=mul(p[0],camera.fx),y=mul(p[1],camera.fy),z=p[2];if(engine.clipFlags(x,y,z))continue;
    const s=mul(div(1,z),lens.scale),sx=add(mul(x,s),lens.cx),sy=sub(lens.cy,mul(mul(y,s),lens.aspect));
    if(!inSight(engine,sx,sy,z))continue;
    const w=mul(sub(sx,add(mul(sub(x,L.glow),s),lens.cx)),2),h=mul(sub(sy,sub(lens.cy,mul(mul(add(mul(L.glow,f(1.6)),y),s),lens.aspect))),2);if(w>MAX_SIZE||h>MAX_SIZE)continue;
    let k=L.pulse;if(engine.fog)k=mul(add(mul(sub(1,mul(z,engine.fog)),0.5),0.5),k);
    else if(engine.haze){const [,near,far]=engine.haze.map(chop),{camera:c}=engine;                       // 0x3142f
      k=mul(sub(1,add(div(mul(sub(z,c.near),sub(far,near)),sub(c.far,c.near)),near)),k);}
    if(L.flare&GLOW)addSprite(raster,images.glow,sx,sy,w,h,[L.r,L.g,L.b].map(c=>Math.trunc(mul(c,k))),false);
    const size=mul(mul(w,L.mult),k);if(!(size>GHOST_MIN))continue;
    const dx=sub(lens.cx,sx),dy=sub(lens.cy,sy),off=div(add(mul(dx,dx),mul(dy,dy)),mul(mul(lens.scale,lens.scale),2)),fade=size>=2*GHOST_MIN?1:div(sub(size,GHOST_MIN),GHOST_MIN);
    const bright=mul(sub(1,off),fade),[r,g,b]=[L.r,L.g,L.b].map(c=>mul(mul(c,1/255),bright));
    for(const [gr,gg,gb,gs,at] of GHOSTS)addSprite(raster,images.lens,sub(lens.cx,mul(at,dx)),sub(lens.cy,mul(at,dy)),gs,gs,[r*gr,g*gg,b*gb].map(Math.trunc),true);
  }
}
