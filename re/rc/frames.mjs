// frames.mjs SNAP OUT.bin: the frame the original DISPLAYS at every main-loop iteration (7 ticks), from the recompile. The engine flips between three 320x240x32 pages with
// VBE 4F07h (0x424fc); the older references (re/golden, goldall.py) read page 0 only, which is 0, 1 or 2 frames old.  OUT = per frame u32 ticks, u32 n, n bytes deflate(320x240 BGRX)
import fs from 'fs'; import zlib from 'zlib'; import { core, R, G, FB, W, H } from './core.mjs';
const [pre, out] = process.argv.slice(2); core.load(pre); const fd = fs.openSync(out, 'w'), h = Buffer.alloc(8), vbe = R.H.int86; let y0 = 0, n = 0;
R.H.int86 = () => { const r = G.getRegs(), rm = R.rd32(r.edx + 20); if (R.rd16(rm + 28) === 0x4f07) y0 = R.rd16(rm + 20); vbe(); };
for (;;) { try { core.step(); } catch (e) { console.log(String(e).slice(0, 90)); break; } const a = FB + y0 * W * 4, b = zlib.deflateRawSync(R.m8.subarray(a, a + W * H * 4), { level: 1 }); h.writeUInt32LE(core.ticks, 0); h.writeUInt32LE(b.length, 4); fs.writeSync(fd, h); fs.writeSync(fd, b); n++; }
console.log(n, 'frames');
