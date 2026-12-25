// fp.js - x87 arithmetic of the original's 3D engine: 24-bit precision, round toward zero (control word 0x1c7f).
// chop(x) (clock.js) is right for one exact product of two floats. A sum or a quotient can be rounded by the JS double first, up to the next float: add/sub/div undo that.
import {chop} from './clock.js';
const f32=new Float32Array(1),i32=new Int32Array(f32.buffer);
const stepDown=v=>{f32[0]=v;i32[0]--;return f32[0];};                     // next float toward zero
export const mul=(a,b)=>chop(a*b);
export function add(a,b){
  const s=a+b,r=chop(s);if(r!==s||r===0)return r;
  const bb=s-a,err=(a-(s-bb))+(b-bb);                                       // two-sum: s+err is the exact sum
  return err!==0&&(err<0)===(s>0)?stepDown(s):r;
}
export const sub=(a,b)=>add(a,-b);
export function div(a,b){
  const q=a/b,r=chop(q);if(r!==q||r===0)return r;
  const rem=a-r*b;return rem!==0&&(rem<0)===(a>0)?stepDown(r):r;            // r*b is exact in a double
}
export function sqrt(x){const q=Math.sqrt(x),r=chop(q);return r===q&&r*r>x?stepDown(r):r;}
