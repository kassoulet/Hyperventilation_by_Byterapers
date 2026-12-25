// engine.js - the player's picture and its images.
export const W=320,H=240,VY=20,VH=200;           // 320x240 mode, 320x200 viewport centred (20 px bars)
// ---------------------------------------------------------------- textures
export class Tex{constructor(w,h,rgba){this.w=w;this.h=h;this.d=rgba;}}   // rgba: Uint32Array (ABGR little endian)
export async function loadTex(url){
  const img=new Image();img.src=url;await img.decode();
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);
  const id=x.getImageData(0,0,c.width,c.height);return new Tex(c.width,c.height,new Uint32Array(id.data.buffer.slice(0)));
}
// The picture (0xffBBGGRR). The scenes add: rows, under, holes, before (see Stage.render)
export class Raster{
  constructor(){this.fb=new Uint32Array(W*H);this.clear();}
  clear(){this.fb.fill(0xff000000);}
}
