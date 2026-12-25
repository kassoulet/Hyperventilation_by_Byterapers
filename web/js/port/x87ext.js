// x87ext.js - x87 arithmetic at 64-bit precision, rounding toward zero (control word 0x1f7f), as the ray tracer of the photos (photos.js) uses it. JavaScript numbers have 53 bits, so a register
// is a pair [value, rest]: the nearest double and what is missing to the exact result (together about 106 bits; the original's own rounding at 64 bits is left out).
// store(): the register written to memory as a double, toward zero. That is what plain JavaScript arithmetic, which rounds to nearest, gets wrong half of the time.
const SPLIT=2**27+1,BELOW=1-2**-53;
const pair=(value,rest)=>{const s=value+rest;return [s,rest-(s-value)];};
const exactSum=(a,b)=>{const s=a+b,v=s-a;return [s,(a-(s-v))+(b-v)];};
const exactProduct=(a,b)=>{const p=a*b,s=SPLIT*a,t=SPLIT*b,a1=s-(s-a),b1=t-(t-b),a2=a-a1,b2=b-b1;return [p,((a1*b1-p)+a1*b2+a2*b1)+a2*b2];};
export const load=v=>[v,0];
export const plus=(x,y)=>{const [s,e]=exactSum(x[0],y[0]),[t,f]=exactSum(x[1],y[1]),[u,g]=pair(s,e+t);return pair(u,g+f);};
export const negate=x=>[-x[0],-x[1]];
export const minus=(x,y)=>plus(x,negate(y));
export const times=(x,y)=>{const [p,e]=exactProduct(x[0],y[0]);return pair(p,e+(x[0]*y[1]+x[1]*y[0]));};
export const over=(x,y)=>{const q=x[0]/y[0],r=minus(x,times(y,[q,0]));return pair(q,r[0]/y[0]);};
export const root=x=>{if(!(x[0]>0))return [0,0];const s=Math.sqrt(x[0]),r=minus(x,exactProduct(s,s));return pair(s,r[0]/(2*s));};
export const store=x=>x[1]!==0&&(x[1]<0)===(x[0]>0)?x[0]*BELOW:x[0];
// the same as a float (24 bits) in memory
export const storeFloat=x=>{const v=store(x),r=Math.fround(v);return Math.abs(r)>Math.abs(v)?Math.fround(r*(1-2**-24)):r;};
