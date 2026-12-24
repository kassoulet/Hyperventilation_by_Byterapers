// trcmp.mjs SNAP TICK TRACE.json [MAX]: needs a TRACE=1 IPA=0 build (GEN=...). First function entries whose registers / st0 differ from the emulator's.
import fs from 'fs'; import vm from 'vm'; import { core, R, G } from './core.mjs';
const [pre, T, tr, max = 12] = process.argv.slice(2); core.load(pre);
if (T === 'funcs') { fs.writeFileSync(tr, JSON.stringify(Object.keys(G.FN).map(Number))); process.exit(); }
while (core.ticks < +T) core.step(); globalThis.TR = []; if (process.env.LIM) { const p = globalThis.TR.push; globalThis.TR.push = function (...a) { if (this.length > 7 * +process.env.LIM) throw new Error('limit'); return p.apply(this, a); }; } globalThis.STEP = () => core.step(); try { vm.runInThisContext('STEP()', { timeout: 15000 }); } catch (e) { console.log(String(e).slice(0, 100)); } const A = globalThis.TR, B = JSON.parse(fs.readFileSync(tr)); let n = 0;
console.log(A.length / 7, B.length);
let j = 0, miss = 0; const h = x => (x >>> 0).toString(16);   // emulator entries the recompile does not log (loop heads, tail jumps) are skipped
const TICK = new Set([0x1d56a, 0x1de94, 0x2a67c, 0x2a8f0]); let i0 = 0; while (TICK.has(A[i0 * 7])) i0++;
for (let i = i0; i * 7 < A.length && n < +max; i++) { const a = A.slice(i * 7, i * 7 + 7), d = []; let k = j; while (k < B.length && k < j + 12 && (B[k][0] !== a[0] || (B[k][5] !== (a[5] >>> 0)))) k++;
  if (!B[k] || B[k][0] !== a[0]) { if (++miss < 4) continue; console.log(i, j, 'FLOW: no emulator call of', h(a[0]), 'esp', h(a[5]), 'emulator next', B.slice(j, j + 6).map(b => h(b[0])).join(' ')); break; }
  const b = B[k]; j = k + 1; miss = 0;
  ['eax', 'edx', 'ebx', 'ecx'].forEach((r, q) => { if ((a[q + 1] >>> 0) !== b[q + 1]) d.push(r + ' js ' + h(a[q + 1]) + ' emu ' + h(b[q + 1])); });
  if (!process.env.NOFP && a[6] !== +b[6] && !(A[i * 7 - 1] === a[6] && B[k - 1]?.[6] === b[6])) d.push('st0 js ' + a[6] + ' emu ' + b[6]); if (d.length) { n++; console.log(i, k, h(b[0]), d.join(', '), ' prev', h(A[i * 7 - 7] || 0)); } }
