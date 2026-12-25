// photos.js - geometry of the two-layer background under the photos (114.9-128.5 s, callback 0x20bc4). A camera circles inside the surface 1e-5*y^4 - x^2 - z^2 + 64 = 0 (a hole that widens up and
// down); one ray per corner of the 40x25 grid of 8x8 cells is intersected with it by solving the quartic, and with a cylinder map at distance 500 for the background layer. The filler interpolates between corners.
// The set-up runs with the x87 at 24-bit precision (c = one operation rounded toward zero); the ray loop 0x202a4 switches to 64-bit precision and only its float32 stores round (c there = a store).
import {load,plus,minus,times,over,root,negate,store,storeFloat} from './x87ext.js';
import {chop as c,EVENT_GRID,FRAME_TIME} from './clock.js';
const NX=41,NY=26,EPS=1e-5,F=Math.fround,THIRD=1/3,[T0,T025,T05,T075,T2,T3,T4,T8,T9,T27,TTHIRD,T1_27,TROOT3]=[0,0.25,0.5,0.75,2,3,4,8,9,27,THIRD,1/27,1.7320508075688772].map(load);
// v^THIRD, the C library's pow (0x39eca), which is right to about 64 bits: one Newton step from the double, then the little that the double THIRD lacks to 1/3
const SHORT=1.850371707708594e-17;
function cbrt(v){
  if(v===0)return T0;const r=load(Math.cbrt(v)),r2=times(r,r),better=plus(r,over(minus(load(v),times(r2,r)),times(r2,T3)));
  return minus(better,load(better[0]*Math.log(Math.abs(v))*SHORT));}
// real roots into out[], return their number.  x^2+bx+c (0x35548)
function quadratic(b,cc,out){
  let D=store(minus(times(load(b),load(b)),times(load(cc),T4)));if(Math.abs(D)<=EPS)D=0;else if(D<0)return 0;const s=load(store(root(load(D)))),B=load(b);
  out[0]=store(times(minus(negate(B),s),T05));out[1]=store(times(minus(s,B),T05));return 2;}
// x^3+ax^2+bx+c (0x355c4): Cardano, or three cosines when all roots are real
function cubic(a,b,cc,out){
  const A=load(a),B=load(b),Q=load(store(times(minus(times(B,T3),times(A,A)),TTHIRD)));
  const R=load(store(times(plus(minus(times(times(times(A,T2),A),A),times(times(B,T9),A)),times(load(cc),T27)),T1_27))),a3=load(store(times(A,TTHIRD)));
  let D=store(plus(times(times(times(T1_27,Q),Q),Q),times(times(R,T025),R)));if(Math.abs(D)<=EPS)D=0;const h=load(store(times(R,T05)));
  if(D>0){const s=load(store(root(load(D)))),u=load(store(cbrt(store(minus(s,h))))),v=cbrt(store(minus(negate(h),s)));out[0]=store(minus(load(store(plus(v,u))),a3));return 1;}
  const m=root(times(negate(TTHIRD),Q)),th=times(load(Math.atan2(root(load(-D))[0],-h[0])),TTHIRD)[0],cs=load(Math.cos(th)),sn=times(load(Math.sin(th)),TROOT3);
  out[0]=store(minus(times(times(cs,T2),m),a3));out[1]=store(minus(times(negate(m),plus(cs,sn)),a3));out[2]=store(minus(times(negate(m),minus(cs,sn)),a3));return 3;}
// x^4+ax^3+bx^2+cx+d (0x357f8): Ferrari, through one root y of the resolvent cubic
const res=[0,0,0];
function quartic(a,b,cc,d,out){
  const A=load(a),B=load(b),C=load(cc),G=load(d),AA=times(A,A),d4=times(G,T4);
  cubic(-b,store(minus(times(A,C),d4)),store(minus(minus(times(times(B,T4),G),times(AA,G)),times(C,C))),res);
  const y=load(res[0]),q=times(A,load(-0.25)),R2=store(plus(minus(times(times(A,T025),A),B),y));let n=0;
  const pairOfRoots=(middle,D)=>{const s=times(root(load(D)),T05);out[n++]=store(plus(middle,s));out[n++]=store(minus(middle,s));};
  if(Math.abs(R2)>EPS){
    if(R2<0)return 0;const R=load(store(root(load(R2)))),X=minus(minus(times(times(A,T075),A),times(R,R)),times(B,T2)),Z=over(minus(minus(times(times(A,T4),B),times(C,T8)),times(AA,A)),times(R,T4));
    let D=store(plus(X,Z)),E=store(minus(X,Z));if(Math.abs(D)<=EPS)D=0;if(Math.abs(E)<=EPS)E=0;const half=times(R,T05);
    if(D>=0)pairOfRoots(plus(half,q),D);
    if(E>=0)pairOfRoots(minus(q,half),E);
    return n;}
  let W=store(minus(times(y,y),d4));if(W<-EPS)return 0;W=load(store(times(root(load(Math.max(W,0))),T2)));const X=load(store(minus(times(times(A,T075),A),times(B,T2))));
  for(const D of [store(plus(X,W)),store(minus(X,W))])if(D>=EPS)pairOfRoots(q,D);
  return n;}
// Camera of call n (0x20bc4): it falls, spirals in and rolls, faster and faster; one step per call, that is per frame.
const dt=FRAME_TIME;export const state={n:0};
function reset(){state.n=0;state.radius=300;state.y=600;state.phase=0;state.roll=0;}reset();
function step(){
  state.n++;const k=c(c(state.n*EVENT_GRID*F(0.002))+1);
  state.phase=(state.phase+Math.trunc(c(k*2.1)))&1023;state.y=c(state.y-c(c(dt*F(30.1))*k));state.radius=c(state.radius-c(c(dt*F(20.1))*k));state.roll=c(c(c(dt*k)*0.2)+state.roll);if(state.radius<=1)state.radius=1;}
export function camera(){
  const a=c(c(state.phase*Math.PI)*0.001953125),pos=[c(Math.cos(a)*state.radius),state.y,c(Math.sin(a)*state.radius)];
  let x=c(0-pos[0]),y=c(c(pos[1]-200)-pos[1]),z=c(0-pos[2]);const n=c(1/c(Math.sqrt(c(c(c(x*x)+c(y*y))+c(z*z)))));x=c(x*n);y=c(y*n);z=c(z*n);   // look at (0, y-200, 0)
  const h=c(1/c(Math.sqrt(c(c(x*x)+c(z*z))))),p=c(x*h),q=c(z*h),up=[c(-p*y),c(c(p*x)+c(q*z)),c(-q*y)],C=c(Math.cos(state.roll)),S=Math.sin(state.roll);
  const right=[c(c(up[0]*S)+c(q*C)),c(up[1]*S),c(c(-p*C)+c(up[2]*S))],top=[c(c(up[0]*C)+c(-q*S)),c(up[1]*C),c(c(p*S)+c(up[2]*C))];
  return {pos,right,top,dir:[x,y,z]};}
const CORNERS=[[-1.6,1],[1.6,1],[-1.6,-1],[1.6,-1]].map(([x,y])=>[F(x),y,F(1.2)]),TURN=16777216*0.15915494309189535;   // 2^24 per 2*pi
const roots=[0,0,0,0];
function trace(cam,tick){                                                                    // 0x202a4
  const {pos,right,top,dir}=cam,P=CORNERS.map(([x,y,z])=>[0,1,2].map(i=>c(right[i]*x+top[i]*y+dir[i]*z+pos[i])));
  const down=F(1/26),across=F(1/41),dL=[0,1,2].map(i=>c(c(P[2][i]-P[0][i])*down)),dR=[0,1,2].map(i=>c(c(P[3][i]-P[1][i])*down)),L=P[0].slice(),Rt=P[1].slice();
  const [ox,oy,oz]=pos,g0=new Int32Array(NX*NY*2),g1=new Int32Array(NX*NY*2),sh=new Int32Array(NX*NY);
  for(let j=0,k=0;j<NY;j++){
    const sx=c(c(Rt[0]-L[0])*across),sy=c(c(Rt[1]-L[1])*across),sz=c(c(Rt[2]-L[2])*across);let [px,py,pz]=L;
    for(let i=0;i<NX;i++,k++){
      let dx=c(px-ox),dy=c(py-oy),dz=c(pz-oz);const len=1/Math.sqrt(dy*dy+dx*dx+dz*dz);dx=c(dx*len);dy=c(dy*len);dz=c(dz*len);
      const X=load(dx),Y=load(dy),Z=load(dz),ox1=load(ox),oy1=load(oy),oz1=load(oz),dy2=times(Y,Y),oy2=times(oy1,oy1);
      const A4=store(times(times(dy2,K1),dy2)),A3=store(times(times(times(dy2,K4),Y),oy1)),A2=store(minus(minus(times(times(dy2,K6),oy2),times(X,X)),times(Z,Z)));
      const A1=store(plus(times(times(times(K4,Y),oy2),oy1),minus(times(times(Z,load(-2)),oz1),times(times(X,T2),ox1)))),A0=store(plus(plus(times(times(oy2,K1),oy2),minus(negate(times(oz1,oz1)),times(ox1,ox1))),load(64)));
      let n=0;const lead=Math.abs(A4)>1e-8?A4:Math.abs(A3)>1e-8?A3:Math.abs(A2)>1e-8?A2:0,inverse=lead?over(load(1),load(lead)):T0,scaled=v=>store(times(load(v),inverse));
      if(lead===0);else if(lead===A4)n=quartic(scaled(A3),scaled(A2),scaled(A1),scaled(A0),roots);else if(lead===A3)n=cubic(scaled(A2),scaled(A1),scaled(A0),roots);else n=quadratic(scaled(A1),scaled(A0),roots);
      let t=NO_HIT;for(let r=0;r<n;r++)if(roots[r]<t&&roots[r]>0)t=roots[r];                        // nearest hit in front of the camera
      const T=c(t),hx=t*dx+px,hy=c(T*dy+py),hz=T*dz+pz;
      const u=Math.trunc(c(Math.atan2(hx,hz)*TURN)),v=Math.trunc(c(Math.sqrt(hx*hx+hz*hz)*65536))-(tick<<16);
      let s=c((360000-T*T+400)-(oy-hy)*(oy-hy)*0.8);if(s<=0)s=1;if(s>=360000)s=360000;                       // brightness falls with the distance
      sh[k]=Math.min(0x3f800000,Math.max(0x1000000,Math.trunc(s*4128768*2.7777777777777775e-06)*256));
      g0[k*2]=u<<9;g0[k*2+1]=v<<8;
      const bx=500*dx+px,by=500*dy+py,bz=500*dz+pz;g1[k*2]=Math.trunc(Math.atan2(bx,bz)*TURN)<<9;g1[k*2+1]=Math.trunc(c(256*(by*256)*256*0.002))<<9;
      px=c(px+sx);py=c(py+sy);pz=c(pz+sz);
    }
    for(let i=0;i<3;i++){L[i]=c(L[i]+dL[i]);Rt[i]=c(Rt[i]+dR[i]);}
  }
  return {g0,g1,sh};}
const [K1,K4,K6]=[1e-5,4e-5,6e-5].map(load);
const NO_HIT=new Float64Array(new Uint32Array([0xe7ff0000,0x42374876]).buffer)[0];                                     // 1e11
let last=null;
// grids (texel coordinates of both layers, brightness; 16.16 fixed point times 256) of the n-th call, n>=1
export function photoGrids(n){
  if(last&&last.n===n)return last.r;if(n<state.n)reset();while(state.n<n)step();
  const r=trace(camera(),n*EVENT_GRID);last={n,r};return r;}
