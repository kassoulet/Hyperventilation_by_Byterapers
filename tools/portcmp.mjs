// portcmp.mjs SHOWN.bin [normal|test] [T0 T1] : the port against every frame the original displays (re/rc/frames.mjs), no tolerance. STEP=n SEED=n: SHOWN.bin was made with another step (ticks per frame) and generator state. Per scene: exact frames, mean |error| /255 per channel over the
// 320x240 screen, worst frame, ms/frame. The port draws t = ticks/70 of the frame.  LIST=1 prints each frame.
import fs from 'fs'; import zlib from 'zlib'; import { loadDemo } from './portnode.mjs'; import { CHAPTERS, chapterAt } from '../web/js/port/scenes.js';
const [file, mode = 'normal', t0 = 0, t1 = 999] = process.argv.slice(2), d = await loadDemo(mode === "test"), fd = fs.openSync(file, 'r'), h = Buffer.alloc(8), S = new Map(); let pos = 0;
const GOLD = !file.includes('shown');   // goldall.py's frames.bin: page 0 only, zlib
while (fs.readSync(fd, h, 0, 8, pos) === 8) {
  const tk = h.readUInt32LE(0), n = h.readUInt32LE(4), t = tk / 70; pos += 8; if (t < +t0 || t >= +t1) { pos += n; continue; }
  const z = Buffer.alloc(n); fs.readSync(fd, z, 0, n, pos); pos += n; const g = GOLD ? zlib.inflateSync(z) : zlib.inflateRawSync(z), c0 = performance.now(); d.renderAt(t + 1e-6); const ms = performance.now() - c0, p = d.R.fb;
  let e = 0, nd = 0; for (let i = 0; i < p.length; i++) { const v = p[i], a = Math.abs((v & 255) - g[i * 4 + 2]), b = Math.abs(((v >> 8) & 255) - g[i * 4 + 1]), c = Math.abs(((v >> 16) & 255) - g[i * 4]); if (a | b | c) nd++; e += a + b + c; } e /= p.length * 3;
  const nm = CHAPTERS[chapterAt(t + 1e-6)].name, k = nm; let s = S.get(k); if (!s) S.set(k, s = { n: 0, ex: 0, e: 0, w: 0, wt: 0, ms: 0, t }); s.n++; if (!nd) s.ex++; s.e += e; s.ms += ms; s.t1 = t; if (e > s.w) { s.w = e; s.wt = t; }
  if (process.env.LIST) console.log(tk, t.toFixed(2), nm, 'pixels', nd, 'err', e.toFixed(3));
}
let N = 0, E = 0, X = 0; for (const [k, s] of S) { N += s.n; E += s.e; X += s.ex; console.log(k.padEnd(14), 'from', s.t.toFixed(1).padStart(6), 'to', s.t1.toFixed(1).padStart(6), 'exact', String(s.ex).padStart(4), '/', String(s.n).padEnd(4), 'mean', (s.e / s.n).toFixed(3).padStart(7), 'worst', s.w.toFixed(2).padStart(6), '@', s.wt.toFixed(1), ' ms', (s.ms / s.n).toFixed(1)); }
console.log(mode, 'ALL exact', X, '/', N, 'mean', (E / N).toFixed(3));
