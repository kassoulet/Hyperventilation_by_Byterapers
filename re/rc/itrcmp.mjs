// itrcmp.mjs SNAP TICK TRACE.json [MAX]: first instructions whose registers / st0 differ from itrace.py's log (GEN = a build with ITRACE=LO-HI)
import fs from 'fs'; import vm from 'vm'; import { core } from './core.mjs';
const [pre, T, tr, max = 6] = process.argv.slice(2), LEN = JSON.parse(fs.readFileSync(tr)).length; core.load(pre); while (core.ticks < +T) core.step(); globalThis.IT = []; { const p = globalThis.IT.push; globalThis.IT.push = function (...a) { if (this.length >= 10 * LEN) throw new Error('limit'); return p.apply(this, a); }; } globalThis.STEP = () => core.step(); try { vm.runInThisContext('STEP()', { timeout: 15000 }); } catch (e) { console.log(String(e).slice(0, 80)); } const A = globalThis.IT, B = JSON.parse(fs.readFileSync(tr)), h = x => (x >>> 0).toString(16); let n = 0;
console.log(A.length / 10, B.length);
for (let i = 0; i < B.length && n < +max; i++) { const a = A.slice(i * 10, i * 10 + 10), b = B[i], d = []; if (a[0] !== b[0]) { console.log(i, 'FLOW js', h(a[0]), 'emu', h(b[0]), 'prev', h(B[i - 1]?.[0])); break; }
  if (a[1] !== b[1]) d.push('sp ' + a[1] + ' emu ' + b[1]); if (!process.env.NOFP && a[2] !== +b[2] && !process.env.NOFP && !(i && A[i * 10 - 8] === a[2] && B[i - 1][2] === b[2])) d.push('st0 js ' + a[2] + ' emu ' + b[2]);
  ['eax', 'ecx', 'edx', 'ebx', 'esi', 'edi', 'ebp'].forEach((r, q) => { if ((a[q + 3] >>> 0) !== b[q + 3]) d.push(r + ' js ' + h(a[q + 3]) + ' emu ' + h(b[q + 3])); });
  if (d.length) { n++; console.log(i, h(b[0]), 'after', h(B[i - 1]?.[0]), d.join(', ')); } }
