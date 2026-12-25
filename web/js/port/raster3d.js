// raster3d.js - the original's triangle mappers for one texture with gouraud light: affine (0x5a73f, inner loop 0x5aac3) for triangles up to 30 pixels in size and
// perspective (0x5a0f8, inner loop 0x5a574: exact every 16 pixels, linear in between) above that. Setup 0x42d48/0x431a4, gradients 0x530a2/0x53182/0x53205/0x53241, edges 0x6124c/0x61698/0x61b78.
// Screen positions, colours and depth are 16.16 integers stepped along edges and spans; every float operation is rounded as the original's x87 does (fp.js).
import {add,sub,mul,div} from './fp.js';
import {chop} from './clock.js';
export const SCREEN=0x5c000000;                                             // the engine leaves the top byte of its colours 0
const FIX=65536,SUBPIX=1/65536,SPAN=16,BIG=30<<16;
const toInt=v=>Math.abs(v)<2**31?Math.trunc(v):-(2**31);                       // fistp: a value that does not fit becomes 0x80000000 (extrapolated span ends)
const ceilFix=v=>(v+0xffff)&0xffff0000;                                     // 16.16 -> next whole pixel, still 16.16
const SHADE=Uint8Array.from({length:64*256},(_,i)=>(i>>8)*(i&255)>>6);
// Vertex arrays shared with the geometry stage, indexed by vertex number.
export class VertexPool{
  constructor(n){const f=()=>new Float32Array(n);this.x=f();this.y=f();this.z=f();this.sx=f();this.sy=f();this.iz=f();this.r=f();this.g=f();this.b=f();this.depth=f();this.envU=f();this.envV=f();this.clip=new Uint8Array(n);this.state=new Uint8Array(n);}
}
// Haze (0x2a714): for red, green and blue 64 rows of 256, value v drawn towards the haze colour by a share that grows with the depth from `near` to `far` (row = top 6 bits of the depth).
export function hazeTable(colour,near,far){
  const T=new Uint8Array(3*64*256),step=Math.fround(1/63),from=chop(near),range=sub(chop(far),from);
  for(let c=0;c<3;c++)for(let row=0;row<64;row++){const share=add(mul(mul(row,range),step),from);
    for(let v=0;v<256;v++)T[c*0x4000+row*256+v]=Math.trunc(add(mul(sub(colour>>(16-8*c)&255,v),share),v));}
  return T;}
export class Raster3D{
  // shade: 64 light rows of 256, colour*row>>6 (0x149a18); the picture is 0xRRGGBB in a Uint32Array of width*height
  constructor(width,height){this.w=width;this.h=height;this.shade=SHADE;this.haze=null;this.rows=null;this.fb=new Uint32Array(width*height);this.zb=new Uint16Array(width*height);
    this.px=new Int32Array(3);this.py=new Int32Array(3);this.u=new Float32Array(3);this.v=new Float32Array(3);this.vert=new Int32Array(3);this.eu=new Float32Array(3);this.ev=new Float32Array(3);this.env=null;
    this.right={i:0,x:0,dx:0,rows:0};this.left={i:0,x:0,dx:0,rows:0,u:0,du:0,v:0,dv:0,iz:0,diz:0,r:0,dr:0,g:0,dg:0,b:0,db:0,z:0,dz:0,eu:0,deu:0,ev:0,dev:0};}
  // rows: null, or a flag per row; the colour of the other rows is not needed, only their depth (which hides or shows flares and particles)
  clear(){this.fb.fill(0);this.zb.fill(0xffff);}
  // P: vertex pool; v0..v2: vertex numbers; uv: [u0,v0,u1,v1,u2,v2] at offset o; back: the face is seen from behind (corner order reversed, 0x42fdd)
  // lit: gouraud light times texel; otherwise the texel alone (0x5b89c, 0x5bdf7)
  // tex: {data (rows of 256 bytes) + pal (256 * 0xRRGGBB), or rgb (rows of 256 * 0xRRGGBB, inner loops 0x5abab/0x5a65c), uMask, vMask, w, h}
  // or screen: true: shows the finished picture of the frame before (rows of 320), unlit and always in perspective (0x42f04, 0x60e00). What is stored is not the colour but the
  // number of the pixel, with the top byte SCREEN; Stage.render puts the colours in
  // env: null, or a second texture that is averaged with the first, unlit and always in perspective (0x43710, 0x5e77c); its coordinates are given per vertex in P.envU, P.envV
  triangle(P,v0,v1,v2,uv,o,back,tex,lit=true,env=null){
    this.lit=lit;this.env=env;
    const V=this.vert,{px,py,u,v}=this;V[0]=back?v2:v0;V[1]=v1;V[2]=back?v0:v2;
    for(let k=0;k<3;k++){px[k]=Math.trunc(mul(P.sx[V[k]],FIX));py[k]=Math.trunc(mul(P.sy[V[k]],FIX));}
    const a=V[0],b=V[1],c=V[2],bcy=sub(P.sy[b],P.sy[c]),acy=sub(P.sy[a],P.sy[c]);
    const det=sub(mul(sub(P.sx[a],P.sx[c]),bcy),mul(sub(P.sx[b],P.sx[c]),acy));if(det===0)return;
    this.bcy=bcy;this.acy=acy;this.invDet=div(1,det);
    const persp=env!==null||tex.screen===true||Math.max(px[0],px[1],px[2])-Math.min(px[0],px[1],px[2])>BIG||Math.max(py[0],py[1],py[2])-Math.min(py[0],py[1],py[2])>BIG;
    for(let k=0;k<3;k++){const q=o+(back?2-k:k)*2;u[k]=mul(mul(uv[q],tex.w),FIX);v[k]=mul(mul(uv[q+1],tex.h),FIX);
      if(persp){u[k]=mul(u[k],P.iz[V[k]]);v[k]=mul(v[k],P.iz[V[k]]);}}
    if(env)for(let k=0;k<3;k++){const i=V[k];this.eu[k]=mul(mul(mul(P.envU[i],env.w),FIX),P.iz[i]);this.ev[k]=mul(mul(mul(P.envV[i],env.h),FIX),P.iz[i]);}
    // top and bottom corner (0x5303c)
    let top=0,ymin=py[0],ymax=py[1];if(py[0]>=py[1]){top=1;ymin=py[1];ymax=py[0];}
    if(ymin>=py[2]){top=2;ymin=py[2];}else if(ymax<=py[2])ymax=py[2];
    const y0=(ymin+0xffff)>>>16,y1=(ymax+0xffff)>>>16;if(y1<=y0)return;
    this.right.i=top;this.left.i=top;
    let n;do n=this.rightEdge(P);while(n<=0);this.right.rows=n>>>16;
    do n=this.leftEdge(P,persp);while(n<=0);this.left.rows=n>>>16;
    if(env)this.fillBlended(P,y0,y1-y0,tex,env);else if(tex.screen)this.fillScreen(P,y0,y1-y0);else if(persp)this.fillPerspective(P,y0,y1-y0,tex);else this.fillAffine(P,y0,y1-y0,tex);
  }
  gradient(qa,qb,qc){return mul(sub(mul(sub(qa,qc),this.bcy),mul(sub(qb,qc),this.acy)),this.invDet);}      // d/dx of a value given at the three corners
  // Next edge on the right side (corners in decreasing order). Returns its height in 16.16; when it is not positive the edge keeps its old values.
  rightEdge(P){
    const E=this.right,V=this.vert,from=E.i,to=from===0?2:from-1;E.i=to;
    const y=ceilFix(this.py[from]),h=(ceilFix(this.py[to])-y)|0;if(h<=0)return h;
    const p=V[from],q=V[to],inv=div(FIX,sub(P.sy[q],P.sy[p])),slope=mul(sub(P.sx[q],P.sx[p]),inv),pre=(y-this.py[from])*SUBPIX;
    E.dx=Math.trunc(slope);E.x=this.px[from]+Math.trunc(mul(slope,pre))|0;return h;
  }
  // Next edge on the left side (increasing order), with the texture, light and depth values that start each span.
  leftEdge(P,persp){
    const E=this.left,V=this.vert,from=E.i,to=from===2?0:from+1;E.i=to;
    const y=ceilFix(this.py[from]),h=(ceilFix(this.py[to])-y)|0;if(h<=0)return h;
    const p=V[from],q=V[to],inv=div(1,sub(P.sy[q],P.sy[p])),pre=(y-this.py[from])*SUBPIX,slope=mul(mul(sub(P.sx[q],P.sx[p]),inv),FIX);
    E.dx=Math.trunc(slope);E.x=this.px[from]+Math.trunc(mul(slope,pre))|0;
    const du=mul(sub(this.u[to],this.u[from]),inv),dv=mul(sub(this.v[to],this.v[from]),inv),u=add(mul(du,pre),this.u[from]),v=add(mul(dv,pre),this.v[from]);
    if(persp){E.du=du;E.dv=dv;E.u=u;E.v=v;E.diz=mul(sub(P.iz[q],P.iz[p]),inv);E.iz=add(mul(E.diz,pre),P.iz[p]);}
    if(this.env){E.deu=mul(sub(this.eu[to],this.eu[from]),inv);E.dev=mul(sub(this.ev[to],this.ev[from]),inv);E.eu=add(mul(E.deu,pre),this.eu[from]);E.ev=add(mul(E.dev,pre),this.ev[from]);}
    if(!persp){E.du=Math.trunc(du);E.dv=Math.trunc(dv);E.u=Math.trunc(u);E.v=Math.trunc(v);}
    let d=mul(sub(P.r[q],P.r[p]),inv);E.dr=Math.trunc(d);E.r=Math.trunc(add(mul(d,pre),P.r[p]));
    d=mul(sub(P.g[q],P.g[p]),inv);E.dg=Math.trunc(d);E.g=Math.trunc(add(mul(d,pre),P.g[p]));
    d=mul(sub(P.b[q],P.b[p]),inv);E.db=Math.trunc(d);E.b=Math.trunc(add(mul(d,pre),P.b[p]));
    d=mul(sub(P.depth[q],P.depth[p]),inv);E.dz=Math.trunc(d);E.z=Math.trunc(add(mul(d,pre),P.depth[p]));
    return h;
  }
  // Light and depth steps per pixel (0x53241, 0x53205)
  spanSteps(P){const [a,b,c]=this.vert;this.dr=Math.trunc(this.gradient(P.r[a],P.r[b],P.r[c]));this.dg=Math.trunc(this.gradient(P.g[a],P.g[b],P.g[c]));
    this.db=Math.trunc(this.gradient(P.b[a],P.b[b],P.b[c]));this.dz=Math.trunc(this.gradient(P.depth[a],P.depth[b],P.depth[c]));}
  // One row down: both edges and the span start values; a finished edge is replaced by the next one.
  nextRow(P,persp){
    const L=this.left,R=this.right;L.x=(L.x+L.dx)|0;R.x=(R.x+R.dx)|0;
    if(persp){L.u=add(L.u,L.du);L.v=add(L.v,L.dv);L.iz=add(L.iz,L.diz);if(this.env){L.eu=add(L.eu,L.deu);L.ev=add(L.ev,L.dev);}}else{L.u=(L.u+L.du)|0;L.v=(L.v+L.dv)|0;}
    L.r=(L.r+L.dr)|0;L.g=(L.g+L.dg)|0;L.b=(L.b+L.db)|0;L.z=(L.z+L.dz)|0;
    if(--L.rows===0)L.rows=this.leftEdge(P,persp)>>>16;
    if(--R.rows===0)R.rows=this.rightEdge(P)>>>16;
  }
  // n pixels at o with texture position u,v (16.16) and steps du,dv. Continues this.r/g/b/z; blue is only remembered at the last pixel that passed the depth test, as the
  // original keeps it in a register that is saved when a pixel is drawn (0x5a59b) and reloaded for the next 16 pixels (0x5a422).
  pixels(o,n,u,v,du,dv,tex){
    const {fb,zb,shade,haze,lit,dr,dg,db,dz}=this,{data,pal,rgb,uMask,vMask}=tex;let {r,g,b,z}=this,saved=b;
    for(;n>0;n--,o++){
      const depth=(z>>>6)&0xffff;
      if(depth<zb[o]){
        saved=b;const at=((v>>>16)&vMask)*256+((u>>>16)&uMask),texel=rgb?rgb[at]:pal[data[at]];zb[o]=depth;
        if(!lit)fb[o]=texel;
        else if(haze){const row=depth>>2&0x3f00;                                                    // 0x5b10a, 0x5b212
          fb[o]=haze[row|shade[(r>>8&0xff00)|(texel>>16&255)]]<<16|haze[0x4000|row|shade[(g>>8&0xff00)|(texel>>8&255)]]<<8|haze[0x8000|row|shade[(b>>8&0xff00)|(texel&255)]];}
        else fb[o]=shade[(r>>8&0xff00)|(texel>>16&255)]<<16|shade[(g>>8&0xff00)|(texel>>8&255)]<<8|shade[(b>>8&0xff00)|(texel&255)];
      }
      r=(r+dr)|0;g=(g+dg)|0;b=(b+db)|0;z=(z+dz)|0;u=(u+du)|0;v=(v+dv)|0;
    }
    this.r=r;this.g=g;this.b=saved;this.z=z;
  }
  depthOnly(o,n){
    const {zb,dz}=this;let z=this.left.z;for(;n>0;n--,o++,z=(z+dz)|0){const depth=(z>>>6)&0xffff;if(depth<zb[o])zb[o]=depth;}
  }
  startSpan(){const L=this.left;this.r=L.r;this.g=L.g;this.b=L.b;this.z=L.z;}
  fillAffine(P,y,height,tex){
    const L=this.left,{u:U,v:V,rows}=this;this.spanSteps(P);const gu=this.gradient(U[0],U[1],U[2]),gv=this.gradient(V[0],V[1],V[2]),du=Math.trunc(gu),dv=Math.trunc(gv);
    for(;;y++){
      const x0=ceilFix(L.x),n=(ceilFix(this.right.x)-x0)|0;
      if(n>0&&rows&&!rows[y])this.depthOnly(y*this.w+(x0>>16),n>>>16);
      else if(n>0){const pre=((x0-L.x)|0)*SUBPIX;this.startSpan();
        this.pixels(y*this.w+(x0>>16),n>>>16,(L.u+Math.trunc(mul(gu,pre)))|0,(L.v+Math.trunc(mul(gv,pre)))|0,du,dv,tex);}
      if(--height===0)return;this.nextRow(P,false);
    }
  }
  fillPerspective(P,y,height,tex){
    const L=this.left,[a,b,c]=this.vert,{u:U,v:V,rows}=this;this.spanSteps(P);
    const gu=this.gradient(U[0],U[1],U[2]),gv=this.gradient(V[0],V[1],V[2]),gz=this.gradient(P.iz[a],P.iz[b],P.iz[c]),gu16=gu*SPAN,gv16=gv*SPAN,gz16=gz*SPAN;
    for(;;y++){
      const x0=ceilFix(L.x),n=(ceilFix(this.right.x)-x0)|0;
      if(n>0&&rows&&!rows[y])this.depthOnly(y*this.w+(x0>>16),n>>>16);
      else if(n>0){
        const pre=((x0-L.x)|0)*SUBPIX;let u=add(mul(gu,pre),L.u),v=add(mul(gv,pre),L.v),iz=add(mul(gz,pre),L.iz),w=div(1,iz),o=y*this.w+(x0>>16);
        let u0=toInt(mul(u,w)),v0=toInt(mul(v,w));this.startSpan();
        for(let left=n>>>16;left>0;left-=SPAN){
          u=add(u,gu16);v=add(v,gv16);iz=add(iz,gz16);w=div(1,iz);const u1=toInt(mul(u,w)),v1=toInt(mul(v,w));
          this.pixels(o,Math.min(left,SPAN),u0,v0,(u1-u0|0)>>4,(v1-v0|0)>>4,tex);o+=SPAN;u0=u1;v0=v1;
        }
      }
      if(--height===0)return;this.nextRow(P,true);
    }
  }
  // As fillPerspective, with a picture of 320 pixels a row (0x611bd). Column and row advance with 32-bit fractions, so nothing is lost by dividing the 16-pixel step. The carry of the
  // row's fraction is used one pixel late (the first one twice), as the loop computes it before the addition it belongs to. The address starts 64 pixels to the right (add ecx,0x100).
  fillScreen(P,y,height){
    const L=this.left,[a,b,c]=this.vert,{u:U,v:V,fb,zb,rows}=this,dz=Math.trunc(this.gradient(P.depth[a],P.depth[b],P.depth[c]));
    const gu=this.gradient(U[0],U[1],U[2]),gv=this.gradient(V[0],V[1],V[2]),gz=this.gradient(P.iz[a],P.iz[b],P.iz[c]);
    for(;;y++){
      const x0=ceilFix(L.x),n=(ceilFix(this.right.x)-x0)|0;
      if(n>0&&rows&&!rows[y])this.depthOnly(y*this.w+(x0>>16),n>>>16);
      else if(n>0){
        const pre=((x0-L.x)|0)*SUBPIX;let u=add(mul(gu,pre),L.u),v=add(mul(gv,pre),L.v),iz=add(mul(gz,pre),L.iz),w=div(1,iz),o=y*this.w+(x0>>16),z=L.z;
        let u0=toInt(mul(u,w)),v0=toInt(mul(v,w));
        for(let left=n>>>16;left>0;left-=SPAN){
          u=add(u,gu*SPAN);v=add(v,gv*SPAN);iz=add(iz,gz*SPAN);w=div(1,iz);const u1=toInt(mul(u,w)),v1=toInt(mul(v,w)),du=u1-u0|0,dv=v1-v0|0;
          const rowStep=dv>>20,rowPart=(dv&0xfffff)*4096,first=(v0&0xffff)*65536;                       // whole rows and 0.32 fraction per pixel; start fraction
          const early=first+rowPart>=2**32?1:0;
          for(let k=0,m=Math.min(left,SPAN);k<m;k++,o++,z=(z+dz)|0){
            const depth=(z>>>6)&0xffff;if(depth>=zb[o])continue;zb[o]=depth;
            const column=(u0>>16)+Math.floor(((u0&0xffff)*16+du*k)/2**20),line=(v0>>16)+(k?rowStep*k+early+Math.floor((first+rowPart*(k-1))/2**32):0);
            fb[o]=SCREEN|(line*320+column&0xffff)+64;}
          u0=u1;v0=v1;
        }
      }
      if(--height===0)return;this.nextRow(P,true);
    }
  }
  // As fillPerspective with two textures, each halved without its lowest bit and added (0x5ec1c). env.bump: slopes at the texel of the first texture move the environment texel (0x5f24c, 0x5f5b6)
  fillBlended(P,y,height,tex,env){
    const L=this.left,[a,b,c]=this.vert,{u:U,v:V,eu:EU,ev:EV,rows,fb,zb}=this,dz=this.dz=Math.trunc(this.gradient(P.depth[a],P.depth[b],P.depth[c]));
    const gu=this.gradient(U[0],U[1],U[2]),gv=this.gradient(V[0],V[1],V[2]),gz=this.gradient(P.iz[a],P.iz[b],P.iz[c]),ge=this.gradient(EU[0],EU[1],EU[2]),gf=this.gradient(EV[0],EV[1],EV[2]);
    const A=colours(tex),B=colours(env),{uMask:au,vMask:av}=tex,{uMask:bu,vMask:bv,bump}=env;
    for(;;y++){
      const x0=ceilFix(L.x),n=(ceilFix(this.right.x)-x0)|0;
      if(n>0&&rows&&!rows[y])this.depthOnly(y*this.w+(x0>>16),n>>>16);
      else if(n>0){
        const pre=((x0-L.x)|0)*SUBPIX;let u=add(mul(gu,pre),L.u),v=add(mul(gv,pre),L.v),e=add(mul(ge,pre),L.eu),f=add(mul(gf,pre),L.ev),iz=add(mul(gz,pre),L.iz),w=div(1,iz),o=y*this.w+(x0>>16),z=L.z;
        let u0=toInt(mul(u,w)),v0=toInt(mul(v,w)),e0=toInt(mul(e,w)),f0=toInt(mul(f,w));
        for(let left=n>>>16;left>0;left-=SPAN){
          u=add(u,gu*SPAN);v=add(v,gv*SPAN);e=add(e,ge*SPAN);f=add(f,gf*SPAN);iz=add(iz,gz*SPAN);w=div(1,iz);
          const u1=toInt(mul(u,w)),v1=toInt(mul(v,w)),e1=toInt(mul(e,w)),f1=toInt(mul(f,w)),du=(u1-u0|0)>>4,dv=(v1-v0|0)>>4,de=(e1-e0|0)>>4,df=(f1-f0|0)>>4;
          for(let k=Math.min(left,SPAN);k>0;k--,o++){
            const depth=(z>>>6)&0xffff;
            if(depth<zb[o]){zb[o]=depth;
              const at=((v0>>>16)&av)*256+((u0>>>16)&au),slope=bump?bump[at]:0;
              fb[o]=(A[at]&0xfefefe)+(B[((f0>>>16)+(slope>>>8)&bv)*256+((e0>>>16)+(slope&255)&bu)]&0xfefefe)>>>1;}
            z=(z+dz)|0;u0=(u0+du)|0;v0=(v0+dv)|0;e0=(e0+de)|0;f0=(f0+df)|0;
          }
          u0=u1;v0=v1;e0=e1;f0=f1;
        }
      }
      if(--height===0)return;this.nextRow(P,true);
    }
  }
}
const colours=t=>t.rgb??(t.colours??=Uint32Array.from(t.data,i=>t.pal[i]));   // a texture as colours instead of palette numbers
