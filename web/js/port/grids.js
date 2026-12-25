// grids.js - the 2D effects of the demo: warped grids of 8 px cells filled with a texture (lava tunnel, swirls, halftone), and the photo grids. Integer pixel rules of the original.
import {W,VY,VH} from '../engine.js';
import {photoGrids} from './photos.js';
const f32=Math.fround;
// ---- two-layer swirl scene (132.74-136.71 s; init 0x21b44, render 0x21f28, grid 0x21c24, cell filler 0x34db4, blend 0x351ef) - verified pixel-exact against the emulator
// 41x26 grid of 8 px cells. Per vertex (x,y = cell offsets from the screen centre + 0.5, t = scene tick): ang=atan2(x,y), D=1.5cos(2ang+.04t)+sin(3ang+.1t)+2.5, rotation by .02t.
// Layer 1 texel coords 5*(x c-y s)*D, 5*(x s+y c)*D (mulju00a); layer 2 (mulju00b) 6cos(.03t+3ang)*r and 3*(4r sin(.3r+.07t)+.01 t D) with r=|(x,y)| (the original's table sqrt);
// shade = clamp(1..63, (.2(sin(.03t+.1x)+1)+.2(cos(.07t+.2y)+1)) * (20(5-D)+40)). All in 16.16 fixed point <<8 (int32 wrap); the filler interpolates them per 8x8 cell in integers.
// Pixel = T1[row][texel1] + T2[row][texel2], T[r][i] = per-channel (palette*r)>>7 (the two layers are halved so that they can be added).
const I32=(v)=>v|0;
const SW_TURN=Math.fround(0.02);
export function swirlGrids(t){   // 0x21c24, operation by operation (r = the square-root table 0x141140, rounded to nearest): c() = one x87 operation at 24 bits rounded toward zero; sin/cos/atan2 results are not rounded
  const NX=41,NY=26,g1=new Int32Array(NX*NY*2),g2=new Int32Array(NX*NY*2),sh=new Int32Array(NX*NY),sin=Math.sin,cos=Math.cos,fix=v=>Math.trunc(v)*256|0;
  const A=c(t*SW_TURN),sn=c(sin(A)),cs=c(cos(A)),t003=m(t,0.03),t004=m(t,0.04),t007=m(t,0.07),t01=m(t,0.1);
  for(let row=0;row<NY;row++)for(let col=0;col<NX;col++){const x=col-20+0.5,y=row-13+0.5,k=row*NX+col,ang=Math.atan2(x,y),ang3=c(ang*3);
    const D=c(c(cos(c(c(ang*2)+t004))*1.5)+c(sin(c(t01+ang3))+2.5));
    g1[k*2]=fix(c(c(c(c(x*cs)-c(y*sn))*D)*327680));g1[k*2+1]=fix(c(c(c(c(y*cs)+c(x*sn))*D)*327680));
    const r=Math.fround(Math.sqrt(x*x+y*y)),swing=c(c(sin(c(m(r,0.3)+t007))*c(r*4))+m(c(t*D),0.01));
    g2[k*2]=fix(c(c(c(cos(c(t003+ang3))*2)*r)*196608));g2[k*2+1]=fix(c(swing*196608));
    const wave=c(m(c(cos(c(t007+m(y,0.2)))+1),0.2)+m(c(c(sin(c(t003+m(x,0.1))))+1),0.2)),near=c(c(c(5-D)*20)*65536);
    const s=c(c(wave*near)+c(c(wave*40)*65536));
    sh[k]=fix(Math.min(Math.max(s,65536),63*65536));}
  return {g1,g2,sh};
}
// render both layers of the grid into 8-bit surfaces exactly as 0x34db4 does, then blend through the row tables
const palOf=(ti,tc)=>{const P=new Int32Array(256*3);for(let i=0;i<ti.d.length;i++){const k=ti.d[i]&255;P[k*3]=tc.d[i]&255;P[k*3+1]=(tc.d[i]>>8)&255;P[k*3+2]=(tc.d[i]>>16)&255;}return P;};
export function swirl2(d,R,t){
  const T=Math.floor(t*70),G=swirlGrids(T),{g1,g2,sh}=G,NX=41,tx1=d.tex['mulju00aidx'],tx2=d.tex['mulju00bidx'],p1=d.tex['mulju00a'],p2=d.tex['mulju00b'];
  if(!tx1||!tx2)return;
  const P1=d.swp1||(d.swp1=palOf(tx1,p1)),P2=d.swp2||(d.swp2=palOf(tx2,p2));
  const fb=R.fb,i1=tx1.d,i2=tx2.d;
  for(let j=0;j<25;j++)for(let i=0;i<40;i++){
    const a=(j*NX+i)*2,b=a+2,c=a+NX*2,e=c+2,s0=j*NX+i;
    const dLu1=I32(g1[c]-g1[a])>>3,dLv1=I32(g1[c+1]-g1[a+1])>>3,dRu1=I32(g1[e]-g1[b])>>3,dRv1=I32(g1[e+1]-g1[b+1])>>3;
    const dLu2=I32(g2[c]-g2[a])>>3,dLv2=I32(g2[c+1]-g2[a+1])>>3,dRu2=I32(g2[e]-g2[b])>>3,dRv2=I32(g2[e+1]-g2[b+1])>>3;
    const dLs=I32(sh[s0+NX]-sh[s0])>>3,dRs=I32(sh[s0+NX+1]-sh[s0+1])>>3;
    let Lu1=g1[a],Lv1=g1[a+1],Ru1=g1[b],Rv1=g1[b+1],Lu2=g2[a],Lv2=g2[a+1],Ru2=g2[b],Rv2=g2[b+1],Ls=sh[s0],Rs=sh[s0+1];
    for(let k=0;k<8;k++){
      Lu1=I32(Lu1+dLu1);Lv1=I32(Lv1+dLv1);Ru1=I32(Ru1+dRu1);Rv1=I32(Rv1+dRv1);Lu2=I32(Lu2+dLu2);Lv2=I32(Lv2+dLv2);Ru2=I32(Ru2+dRu2);Rv2=I32(Rv2+dRv2);Ls=I32(Ls+dLs);Rs=I32(Rs+dRs);
      const su1=I32(Ru1-Lu1)>>19,sv1=I32(Rv1-Lv1)>>19,su2=I32(Ru2-Lu2)>>19,sv2=I32(Rv2-Lv2)>>19,ss=I32(Rs-Ls)>>19;
      let cu1=Lu1>>>16,cv1=Lv1>>>16,cu2=Lu2>>>16,cv2=Lv2>>>16,cs=Ls>>>16;
      let o=(VY+j*8+k)*W+i*8;
      for(let x=0;x<8;x++,o++){
        const ta=i1[(((cv1>>8)&255)<<8)|((cu1>>8)&255)]&255,tb=i2[(((cv2>>8)&255)<<8)|((cu2>>8)&255)]&255,row=(cs>>8)&255;
        const r=((P1[ta*3]*row)>>7)+((P2[tb*3]*row)>>7),g=((P1[ta*3+1]*row)>>7)+((P2[tb*3+1]*row)>>7),bl=((P1[ta*3+2]*row)>>7)+((P2[tb*3+2]*row)>>7);
        fb[o]=0xff000000|((bl&255)<<16)|((g&255)<<8)|(r&255);
        cu1+=su1;cv1+=sv1;cu2+=su2;cv2+=sv2;cs+=ss;}
    }}
}
// ---- halftone swirl scene (136.9-139.8 s; init 0x25c9c, render 0x25d80): two 41x26 layers (mefis / forcemao, filled by the same cell filler 0x34db4 as the swirl) are
// mixed per 8x8 block through a circular mask (table at [0x137df0], 32 growing discs + their inverses); the block's disc index is 63*L/(a^2+b^2+L) with (a,b) the pixel's offset from a moving centre.
// The demo runs the x87 in single precision with chop rounding (every + - * / sqrt result is truncated to 24 bits; sin/cos are not) - c() reproduces it (about 92% of the vertices bit-exact, the rest differ by < 1e-4 texel).
const _f32=new Float32Array(1),_i32=new Int32Array(_f32.buffer);
// product rounded toward zero to 24 bits when a constant is a 53-bit double: a*b is not exact in a JS double, and when it rounds up onto a float the chopped result is one step lower
function m(a,b){
  const p=a*b;if(Math.fround(p)!==p||p===0)return c(p);
  let q=134217729*a;const ah=q-(q-a),al=a-ah;q=134217729*b;const bh=q-(q-b),bl=b-bh,e=((ah*bh-p)+ah*bl+al*bh)+al*bl;   // exact product = p+e
  if(e===0||(e>0)===(p>0))return p;_f32[0]=p;_i32[0]--;return _f32[0];}
function c(v){_f32[0]=v;const f=_f32[0];if(Math.abs(f)>Math.abs(v)){_i32[0]--;return _f32[0];}return f;}
export function forceGrids(t){
  const NX=41,NY=26,g1=new Int32Array(NX*NY*2),g2=new Int32Array(NX*NY*2),T=k=>m(t,k),sin=Math.sin,cos=Math.cos;
  for(let row=0;row<NY;row++)for(let col=0;col<NX;col++){
    const x=col-20,y=row-13,k=(row*NX+col)*2,r=c(Math.sqrt(x*x+y*y)),P=c(r*r);
    const S1=c(c(sin(m(P,0.00034))*2)+10),Cc=c(cos(m(P,0.0013))+5),A1=c(x*S1),B1=c(Cc*y);
    const sn=c(sin(c(m(r,0.3)+T(0.116)))*0.5),th=c(c(sin(c(m(r,0.7)+T(0.022)))*0.6)+sn),ct=cos(th),st=sin(th);
    g1[k]=Math.trunc(c(c(c(ct*A1)-c(st*B1))-c(cos(T(0.006))*256))*65536)*256|0;g1[k+1]=Math.trunc(c(c(c(ct*A1)-c(ct*B1))-c(sin(T(0.007))*256))*65536)*256|0;
    const Sx=c(sin(m(c(r*x),0.001))+6),Cy=c(c(cos(m(c(r*y),0.002))*2)+14),A2=c(x*Sx),B2=c(Cy*y);
    const ph=c(c(sin(c(m(r,0.3)+T(0.003)))*0.3)+c(c(sin(c(m(r,0.3)+T(0.004)))*0.64)+T(0.07))),c2=cos(-ph),s2=sin(-ph);
    g2[k]=Math.trunc(c(c(c(c2*A2)-c(s2*B2))+c(sin(T(0.003))*256))*65536)*256|0;g2[k+1]=Math.trunc(c(c(c(s2*A2)+c(c2*B2))+c(sin(T(0.005))*256))*65536)*256|0;}
  return {g1,g2};
}
// cell filler 0x34db4 into an 8-bit 320x200 surface (same integer pipeline as the swirl scene)
function fillLayer(g,idx,out){
  const NX=41;
  for(let j=0;j<25;j++)for(let i=0;i<40;i++){
    const a=(j*NX+i)*2,b=a+2,cc=a+NX*2,e=cc+2,dLu=I32(g[cc]-g[a])>>3,dLv=I32(g[cc+1]-g[a+1])>>3,dRu=I32(g[e]-g[b])>>3,dRv=I32(g[e+1]-g[b+1])>>3;
    let Lu=g[a],Lv=g[a+1],Ru=g[b],Rv=g[b+1];
    for(let k=0;k<8;k++){
      Lu=I32(Lu+dLu);Lv=I32(Lv+dLv);Ru=I32(Ru+dRu);Rv=I32(Rv+dRv);
      const su=I32(Ru-Lu)>>19,sv=I32(Rv-Lv)>>19;let cu=Lu>>>16,cv=Lv>>>16,o=(j*8+k)*320+i*8;
      for(let x=0;x<8;x++,o++){out[o]=idx[(((cv>>8)&255)<<8)|((cu>>8)&255)]&255;cu+=su;cv+=sv;}
    }}
}
// The ray-traced two-layer effect (callback 0x20bc4): grids from port/photos.js, cell filler 0x34db4 into two layers, compositor 0x351ef:
// per pixel (c1*s>>7)+(c2*s>>7) per channel, s = shade (top byte of a 32-bit value interpolated bilinearly inside each 8x8 cell).
function fillRGB(g,tex,out){
  const NX=41,td=tex.d;
  for(let j=0;j<25;j++)for(let i=0;i<40;i++){
    const a=(j*NX+i)*2,b=a+2,cc=a+NX*2,e=cc+2,dLu=I32(g[cc]-g[a])>>3,dLv=I32(g[cc+1]-g[a+1])>>3,dRu=I32(g[e]-g[b])>>3,dRv=I32(g[e+1]-g[b+1])>>3;
    let Lu=g[a],Lv=g[a+1],Ru=g[b],Rv=g[b+1];
    for(let k=0;k<8;k++){
      Lu=I32(Lu+dLu);Lv=I32(Lv+dLv);Ru=I32(Ru+dRu);Rv=I32(Rv+dRv);
      const su=I32(Ru-Lu)>>19,sv=I32(Rv-Lv)>>19;let cu=Lu>>>16,cv=Lv>>>16,o=(j*8+k)*320+i*8;
      for(let x=0;x<8;x++,o++){out[o]=td[(((cv>>8)&255)<<8)|((cu>>8)&255)];cu+=su;cv+=sv;}
    }}
}
let _hl1=null,_hl2=null;
export function holeScene(d,R,n){   // n = call number of the callback, from 1 (one per 7 ticks)
  const t1=d.tex['holemap0'],t2=d.tex['holemap1'];if(!t1||!t2)return;
  const {g0,g1,sh}=photoGrids(n);
  if(!_hl1){_hl1=new Uint32Array(64000);_hl2=new Uint32Array(64000);}
  fillRGB(g0,t1,_hl1);fillRGB(g1,t2,_hl2);
  const fb=R.fb;
  for(let j=0;j<25;j++)for(let i=0;i<40;i++){
    const a=j*41+i,TL=sh[a],TR=sh[a+1],BL=sh[a+41],BR=sh[a+42];
    let L=TL,Rt=TR;const dL=I32(BL-TL)>>3,dR=I32(BR-TR)>>3;
    for(let k=0;k<8;k++){
      Rt=I32(Rt+dR);L=I32(L+dL);const step=I32(Rt-L)>>19;let cur=L>>>16,o=(j*8+k)*320+i*8;
      for(let x=0;x<8;x++,o++){const s=(cur>>8)&255,p=_hl1[o],q=_hl2[o];cur+=step;
        const r=((p&255)*s>>7)+((q&255)*s>>7),g=(((p>>8)&255)*s>>7)+(((q>>8)&255)*s>>7),b=(((p>>16)&255)*s>>7)+(((q>>16)&255)*s>>7);
        fb[(VY+j*8+k)*W+i*8+x]=0xff000000|(b<<16)|(g<<8)|r;}
    }}
}
let _fmask=null;
export function force(d,R,t){
  const T=Math.floor(t*70+1e-6),tx1=d.tex['mefisidx'],tx2=d.tex['forcemaoidx'];
  if(!tx1||!tx2)return;
  const P1=d.fp1||(d.fp1=palOf(tx1,d.tex['mefis'])),P2=d.fp2||(d.fp2=palOf(tx2,d.tex['forcemao']));
  if(!_fmask){_fmask=new Uint8Array(4096);
    for(let e=0;e<32;e++){const rad=c(c(c((32-e)*0.03125)*8)*0.68);
      for(let y=0;y<8;y++)for(let x=0;x<8;x++){const inside=Math.sqrt((4-(y+.5))**2+(4-(x+.5))**2)<rad?1:0;_fmask[e*64+y*8+x]=inside;_fmask[2048+e*64+y*8+x]=1-inside;}}}
  if(!d.fA){d.fA=new Uint8Array(64000);d.fB=new Uint8Array(64000);}
  const G=forceGrids(T);fillLayer(G.g1,tx1.d,d.fA);fillLayer(G.g2,tx2.d,d.fB);
  const L=c(c(Math.cos(c(m(T,0.034)+3.0159289474462017))*15000)+17000),fb=R.fb;
  for(let j=0;j<25;j++)for(let i=0;i<40;i++){
    const a=c(c(Math.cos(m(T,0.11))*100)+c(i*8-160)),b=c(c(Math.sin(m(T,0.093))*90)+c(j*8-100)),F=c(L/c(c(c(a*a)+c(b*b))+L)),disc=(c(F*63)&63)*64;
    for(let y=0;y<8;y++)for(let x=0;x<8;x++){
      const o=(j*8+y)*320+i*8+x,sel=_fmask[disc+y*8+x],P=sel?P2:P1,k=(sel?d.fB:d.fA)[o]*3;
      fb[(VY+j*8+y)*W+i*8+x]=0xff000000|(P[k+2]<<16)|(P[k+1]<<8)|P[k];}}
}
// ---- 140.0-143.8 s: morph2.3ds object over a 4-attractor warped grid (callback 0x25ac8, grid 0x25738, textures blob.png 8-bit + its palette). x87 is single-precision/chop like the halftone scene (c()).
// per attractor k (0x106644, stride 0x1c): centre (cx,cy) = cosines of the scene tick, strength; vertex (i*8,j*8): (u,v) = 524288*(i,j) + sum dx*str/(r2+500) (float32 accumulators, fistp truncates), shade 3145727.5 * prod((r2+500)/15000 < 1), clamped >= 2048, row = shade>>16
function morphGrid(T){
  const P=Math.PI,K=16777216,cos=Math.cos,tk=T,
    cc=(ph,fr,A,B)=>c(c(cos(c(c(tk+ph)*c(fr*P)))*A)+B),
    cd=(ph,fr,A,B)=>c(c(cos(c(c(c(tk+ph)-0.2)*c(fr*P)))*A)+B);
  const f1=Math.fround(0.0212),f2=Math.fround(0.0301),f3=Math.fround(0.0492),f4=Math.fround(0.0334);
  const sA=(_,B)=>c(c(c(cos(m(c(tk+0.82),0.043))*130)*K)+B),sB=(amp,B)=>c(c(c(cos(m(tk,0.06))*amp)*K)+B);
  const A=[[cc(1300,f1,35,100),cc(1030,f2,30,100),sA(0,-150)],[cd(1300,f1,35,140),cd(1030,f2,30,100),sB(100,-120)],
           [cc(120,f3,35,180),cc(710,f4,30,100),sA(0,-140)],[cd(120,f3,35,220),cd(710,f4,30,100),sB(105,-120)]];
  const NX=41,NY=26,g=new Int32Array(NX*NY*2),sh=new Int32Array(NX*NY);
  for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){
    let U=0,V=0,s=3145727;
    for(const [cx,cy,st] of A){const dx=c(i*8-cx),dy=c(j*8-cy),r2=c(c(c(dx*dx)+c(dy*dy))+500),inv=c(1/r2);
      U=c(c(c(c(dx*st)*inv)+U));V=c(c(c(c(dy*st)*inv)+V));
      const f=c(r2*(1/15000));if(f<1)s=c(s*f);}
    const k=j*NX+i;g[k*2]=Math.trunc(c(i*524288+U))*256|0;g[k*2+1]=Math.trunc(c(j*524288+V))*256|0;sh[k]=(s<2048?2048:Math.trunc(s))*256|0;}
  return {g,sh};
}
export function morphBG(d,R,T){
  const tx=d.tex['blobidx'],tc=d.tex['blob'];if(!tx||!tc)return;
  const P=d.mbp||(d.mbp=palOf(tx,tc)),G=morphGrid(T),g=G.g,sh=G.sh,NX=41,idx=tx.d,fb=R.fb;
  for(let j=0;j<25;j++)for(let i=0;i<40;i++){
    const a=(j*NX+i)*2,b=a+2,cc=a+NX*2,e=cc+2,s0=j*NX+i;
    const dLu=I32(g[cc]-g[a])>>3,dLv=I32(g[cc+1]-g[a+1])>>3,dRu=I32(g[e]-g[b])>>3,dRv=I32(g[e+1]-g[b+1])>>3,dLs=I32(sh[s0+NX]-sh[s0])>>3,dRs=I32(sh[s0+NX+1]-sh[s0+1])>>3;
    let Lu=g[a],Lv=g[a+1],Ru=g[b],Rv=g[b+1],Ls=sh[s0],Rs=sh[s0+1];
    for(let k=0;k<8;k++){
      Lu=I32(Lu+dLu);Lv=I32(Lv+dLv);Ru=I32(Ru+dRu);Rv=I32(Rv+dRv);Ls=I32(Ls+dLs);Rs=I32(Rs+dRs);
      const su=I32(Ru-Lu)>>19,sv=I32(Rv-Lv)>>19,ss=I32(Rs-Ls)>>19;let cu=Lu>>>16,cv=Lv>>>16,cs=Ls>>>16,o=(VY+j*8+k)*W+i*8;
      for(let x=0;x<8;x++,o++){const ti=idx[(((cv>>8)&255)<<8)|((cu>>8)&255)]&255,row=(cs>>8)&255;
        fb[o]=0xff000000|((((P[ti*3+2]*row)>>7)&255)<<16)|((((P[ti*3+1]*row)>>7)&255)<<8)|(((P[ti*3]*row)>>7)&255);cu+=su;cv+=sv;cs+=ss;}
    }}
}
// ---- lava tunnel (30.1-44.3 s), exact: callback 0x23528 = grid 0x23350 (3 attractors, x87 single/chop like morphGrid) -> 8-bit cell filler 0x34db4 on forcemap's indices -> 0x34d0c/0x34fb2: pal*row>>6 through the
// 64-row LUT, row = the shade interpolated per 8x8 cell (swirl pipeline). Verified 0 differing bytes against the emulator (re/tun_oracle.py) on the 320x200 viewport.
const LAVA=[[0.0081,0.007,500,230,671088640],[0.0123,0.0084,320,600,-335544320],[0.0092,0.0064,120,730,167772160]].map(a=>[Math.fround(a[0]),Math.fround(a[1]),a[2],a[3],a[4]]);
function lavaGrid(T){
  const P=Math.PI,cos=Math.cos,A=LAVA.map(([fx,fy,px,py,st])=>[c(c(cos(c(c(T+px)*c(fx*P)))*150)+160),c(c(cos(c(c(T+py)*c(fy*P)))*90)+100),st]);
  const NX=41,NY=26,g=new Int32Array(NX*NY*2),sh=new Int32Array(NX*NY);
  for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){
    let U=0,V=0,s=4194303;
    for(const [cx,cy,st] of A){const dx=c(i*8-cx),dy=c(j*8-cy),r2=c(c(c(dx*dx)+c(dy*dy))+500),inv=c(1/r2);
      U=c(c(c(dx*st)*inv)+U);V=c(c(c(dy*st)*inv)+V);
      const f=c(c(r2+5000)*(1/15000));if(f<1)s=c(s*f);}
    const k=j*NX+i;g[k*2]=Math.trunc(c(c(i*524288)+U))*256|0;g[k*2+1]=Math.trunc(c(c(j*524288)+V))*256|0;sh[k]=Math.trunc(s)*256|0;}
  return {g,sh};
}
export function lavaTunnel(d,R,T){
  const tx=d.tex['forcemapidx'],tc=d.tex['forcemap'];if(!tx||!tc)return;
  const P=d.lvp||(d.lvp=palOf(tx,tc)),{g,sh}=lavaGrid(T),NX=41,idx=tx.d,fb=R.fb;
  for(let j=0;j<25;j++)for(let i=0;i<40;i++){
    const a=(j*NX+i)*2,b=a+2,cc=a+NX*2,e=cc+2,s0=j*NX+i;
    const dLu=I32(g[cc]-g[a])>>3,dLv=I32(g[cc+1]-g[a+1])>>3,dRu=I32(g[e]-g[b])>>3,dRv=I32(g[e+1]-g[b+1])>>3,dLs=I32(sh[s0+NX]-sh[s0])>>3,dRs=I32(sh[s0+NX+1]-sh[s0+1])>>3;
    let Lu=g[a],Lv=g[a+1],Ru=g[b],Rv=g[b+1],Ls=sh[s0],Rs=sh[s0+1];
    for(let k=0;k<8;k++){
      Lu=I32(Lu+dLu);Lv=I32(Lv+dLv);Ru=I32(Ru+dRu);Rv=I32(Rv+dRv);Ls=I32(Ls+dLs);Rs=I32(Rs+dRs);
      const su=I32(Ru-Lu)>>19,sv=I32(Rv-Lv)>>19,ss=I32(Rs-Ls)>>19;let cu=Lu>>>16,cv=Lv>>>16,cs=Ls>>>16,o=(VY+j*8+k)*W+i*8;
      for(let x=0;x<8;x++,o++){const ti=idx[(((cv>>8)&255)<<8)|((cu>>8)&255)]&255,row=(cs>>8)&255;
        fb[o]=0xff000000|((((P[ti*3+2]*row)>>6)&255)<<16)|((((P[ti*3+1]*row)>>6)&255)<<8)|(((P[ti*3]*row)>>6)&255);cu+=su;cv+=sv;cs+=ss;}
    }}
}
// ---- first swirl scene (128.6-132.8 s): callback 0x254a8 = grid 0x2522c (two attractors, same field as the lava tunnel's) -> cell filler -> shade; the morph.3ds object goes on top (port/scenes.js)
const SW1={fx:0.0212,fy:0.0301,px:1300,py:1030,lag0:40,lag1:20,amp:40,mx:160,my:100,s0:0.02,a0:150,b0:-150,s1:0.03,a1:180,b1:-140,k:16777216,r0:500,r1:200,kf:1/14000};   // 0x101c82-0x101cf6, 0x106614-0x106620
export function swirl1Grid(T){
  const F=Math.fround,cos=Math.cos,PI=Math.PI,w1=c(F(SW1.fx)*PI),w2=c(F(SW1.fy)*PI),at=(ph,lag,w,amp,mid)=>c(c(cos(c(c(c(T+ph)+lag)*w))*amp)+mid);
  const A=[[at(SW1.px,SW1.lag0,w1,SW1.amp,SW1.mx),at(SW1.py,SW1.lag0,w2,SW1.amp,SW1.my),c(c(c(cos(m(T+200,SW1.s0))*SW1.a0)*SW1.k)+SW1.b0)],
           [at(SW1.px,SW1.lag1,w1,SW1.amp,SW1.mx),at(SW1.py,SW1.lag1,w2,SW1.amp,SW1.my),c(c(c(cos(m(T,SW1.s1))*SW1.a1)*SW1.k)+SW1.b1)]];
  const NX=41,NY=26,g=new Int32Array(NX*NY*2),sh=new Int32Array(NX*NY);
  for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){
    let U=0,V=0,s=4194303;
    for(const [cx,cy,st] of A){const dx=c(i*8-cx),dy=c(j*8-cy),r2=c(c(c(dx*dx)+c(dy*dy))+SW1.r0),inv=c(1/r2);
      U=c(c(c(dx*st)*inv)+U);V=c(c(c(dy*st)*inv)+V);const f=m(c(r2+SW1.r1),SW1.kf);if(f<1)s=c(s*f);}
    const k=j*NX+i;g[k*2]=Math.trunc(c(c(i*524288)+U))*256|0;g[k*2+1]=Math.trunc(c(c(j*524288)+V))*256|0;sh[k]=Math.trunc(s)*256|0;}
  return {g,sh};
}
// texture through a grid of (u,v) and brightness, 8x8 cells, colour*row>>shift (cell filler 0x34db4 + shade composer 0x34fb2)
function fillShaded(R,g,sh,td,shift){
  const NX=41,fb=R.fb;
  for(let j=0;j<25;j++)for(let i=0;i<40;i++){
    const a=(j*NX+i)*2,b=a+2,cc=a+NX*2,e=cc+2,s0=j*NX+i;
    const dLu=I32(g[cc]-g[a])>>3,dLv=I32(g[cc+1]-g[a+1])>>3,dRu=I32(g[e]-g[b])>>3,dRv=I32(g[e+1]-g[b+1])>>3,dLs=I32(sh[s0+NX]-sh[s0])>>3,dRs=I32(sh[s0+NX+1]-sh[s0+1])>>3;
    let Lu=g[a],Lv=g[a+1],Ru=g[b],Rv=g[b+1],Ls=sh[s0],Rs=sh[s0+1];
    for(let k=0;k<8;k++){
      Lu=I32(Lu+dLu);Lv=I32(Lv+dLv);Ru=I32(Ru+dRu);Rv=I32(Rv+dRv);Ls=I32(Ls+dLs);Rs=I32(Rs+dRs);
      const su=I32(Ru-Lu)>>19,sv=I32(Rv-Lv)>>19,ss=I32(Rs-Ls)>>19;let cu=Lu>>>16,cv=Lv>>>16,cs=Ls>>>16,o=(VY+j*8+k)*W+i*8;
      for(let x=0;x<8;x++,o++){const p=td[(((cv>>8)&255)<<8)|((cu>>8)&255)],row=(cs>>8)&255;
        fb[o]=0xff000000|((((p>>16)&255)*row>>shift&255)<<16)|((((p>>8)&255)*row>>shift&255)<<8)|((p&255)*row>>shift&255);cu+=su;cv+=sv;cs+=ss;}
    }}
}
export function swirl1(d,R,T){
  const G=swirl1Grid(T);fillShaded(R,G.g,G.sh,d.tex['fil'].d,7);
}
// ---- iso-surface scene #2 (172-185.8 s): callbacks 0x23814 (init), 0x239bc (render), 0x23ac0 (sampler); textures metamap0 / metaenv0 / bump.png
// 10 balls rise/fall along y by a per-frame speed and re-enter at +-1000 with a new random (x,z) (rand() = Watcom LCG, srand(time()) in the original -> the sequence below is just one valid one).
const ISB_SPEED=[40,-20,-40,134,40,-35,50,57,-90,68];
const lcg=(s)=>{const st={s:s>>>0};st.next=()=>{st.s=(Math.imul(st.s,0x41c64e6d)+0x3039)>>>0;return (st.s>>>16)&0x7fff;};return st;};
// assets/isoballs.json = the reference run's initial (x,z) and re-entry (x,z) per wrap, logged from the emulator at 0x23ac0 (the original draws them from the C rand() shared with other
// consumers, seeded by time()); beyond the logged range the Watcom LCG takes over.
export function isoBalls(d,n){
  const D=d.isoballs,r=lcg(D.seed),B=D.init.map(([x,z])=>[x,0,z]),W2=new Map(D.wraps.map(w=>[w[0]*10+w[1],w]));
  for(let k=0;k<n;k++)for(let i=0;i<10;i++){const b=B[i];b[1]+=ISB_SPEED[i];let wrap=false;
    if(b[1]>=1000){b[1]=-1000;wrap=true;}else if(!(b[1]>-1000)){b[1]=1000;wrap=true;}
    if(wrap){const w=W2.get(k*10+i);if(w){b[0]=w[2];b[2]=w[3];}else{b[0]=r.next()%400;b[2]=r.next()%400;}}}
  return B;
}
