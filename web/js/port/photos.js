// photos.js - geometry of the two-layer background under the photos (114.9-128.5 s, callback 0x20bc4). A camera circles inside the surface 1e-5*y^4 - x^2 - z^2 + 64 = 0 (a hole that widens up and
// down); one ray per corner of the 40x25 grid of 8x8 cells is intersected with it by solving the quartic, and with a cylinder map at distance 500 for the background layer. The filler interpolates between corners.
// The set-up runs with the x87 at 24-bit precision (c = one operation rounded toward zero); the ray loop 0x202a4 switches to 64-bit precision and only its float32 stores round (c there = a store).
const f32=new Float32Array(1),i32=new Int32Array(f32.buffer);
function c(v){f32[0]=v;if(Math.abs(f32[0])>Math.abs(v))i32[0]--;return f32[0];}
const NX=41,NY=26,EPS=1e-5,F=Math.fround,THIRD=1/3;
const cbrt=v=>v<0?-Math.pow(-v,THIRD):Math.pow(v,THIRD);
// real roots into out[], return their number.  x^2+bx+c (0x35548)
function quadratic(b,cc,out){
  let D=b*b-4*cc;if(Math.abs(D)<=EPS)D=0;else if(D<0)return 0;const s=Math.sqrt(D);out[0]=(-b-s)*0.5;out[1]=(s-b)*0.5;return 2;}
// x^3+ax^2+bx+c (0x355c4): Cardano, or three cosines when all roots are real
function cubic(a,b,cc,out){
  const Q=(3*b-a*a)*THIRD,R=(2*a*a*a-9*a*b+27*cc)*0.037037037037037042,h=R*0.5,a3=a*THIRD;let D=0.037037037037037042*Q*Q*Q+0.25*R*R;if(Math.abs(D)<=EPS)D=0;
  if(D>0){const s=Math.sqrt(D);out[0]=cbrt(s-h)+cbrt(-h-s)-a3;return 1;}
  const m=Math.sqrt(-THIRD*Q),th=Math.atan2(Math.sqrt(-D),-h)*THIRD,cs=Math.cos(th),sn=Math.sin(th)*1.7320508075688772;
  out[0]=2*m*cs-a3;out[1]=-m*(cs+sn)-a3;out[2]=-m*(cs-sn)-a3;return 3;}
// x^4+ax^3+bx^2+cx+d (0x357f8): Ferrari, through one root y of the resolvent cubic
const res=[0,0,0];
function quartic(a,b,cc,d,out){
  cubic(-b,a*cc-4*d,(4*b*d-a*a*d)-cc*cc,res);const y=res[0],q=-0.25*a,R2=0.25*a*a-b+y;let n=0;
  if(Math.abs(R2)>EPS){
    if(R2<0)return 0;const R=Math.sqrt(R2),X=0.75*a*a-R*R-2*b,Z=(4*a*b-8*cc-a*a*a)/(4*R);let D=X+Z,E=X-Z;if(Math.abs(D)<=EPS)D=0;if(Math.abs(E)<=EPS)E=0;
    if(D>=0){const s=Math.sqrt(D);out[n++]=(R+s)*0.5+q;out[n++]=(R-s)*0.5+q;}
    if(E>=0){const s=Math.sqrt(E);out[n++]=(s-R)*0.5+q;out[n++]=q-(R+s)*0.5;}
    return n;}
  let W=y*y-4*d;if(W<-EPS)return 0;W=2*Math.sqrt(Math.max(W,0));const X=0.75*a*a-2*b;
  for(const D of [X+W,X-W])if(D>=EPS){const s=Math.sqrt(D)*0.5;out[n++]=q+s;out[n++]=q-s;}
  return n;}
// Camera of call n (0x20bc4): it falls, spirals in and rolls, faster and faster; one step per call, 7 ticks each in the reference run.
const dt=c(0.1);export const state={n:0};   // 0.1 = seconds per call
function reset(){state.n=0;state.radius=300;state.y=600;state.phase=0;state.roll=0;}reset();
function step(){
  state.n++;const k=c(c(state.n*7*F(0.002))+1);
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
      const dy2=dy*dy,oy2=oy*oy,A4=dy2*1e-5*dy2,A3=dy2*4e-5*dy*oy,A2=dy2*6e-5*oy2-dx*dx-dz*dz,A1=4e-5*dy*oy2*oy+(dz*-2*oz-dx*2*ox),A0=oy2*1e-5*oy2+(-(oz*oz)-ox*ox)+64;
      let n=0;if(Math.abs(A4)>1e-8){const v=1/A4;n=quartic(A3*v,A2*v,A1*v,A0*v,roots);}else if(Math.abs(A3)>1e-8){const v=1/A3;n=cubic(A2*v,A1*v,A0*v,roots);}else if(Math.abs(A2)>1e-8){const v=1/A2;n=quadratic(A1*v,A0*v,roots);}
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
const NO_HIT=new Float64Array(new Uint32Array([0xe7ff0000,0x42374876]).buffer)[0];                                     // 1e11
let last=null;
// grids (texel coordinates of both layers, brightness; 16.16 fixed point times 256) of the n-th call, n>=1
export function photoGrids(n){
  if(last&&last.n===n)return last.r;if(n<state.n)reset();while(state.n<n)step();
  const r=trace(camera(),n*7);last={n,r};return r;}
