// seekcmp.mjs SHOWN.bin [SECONDS] [SEEKS]: what the player shows while playing and after seeks, against the frames of the original (re/rc/frames.mjs), no tolerance. STEP and SEED as for
// portcmp.mjs. Simulated display: 60 refreshes a second, a late one waits for the next. Every start plays SECONDS (default 2); then SEEKS (default 300) jumps to frames all over the demo.
// Only pictures of ticks that are frames of the run can be compared. The file is read piece by piece.
import fs from 'fs'; import zlib from 'zlib'; import { loadDemo } from './portnode.mjs';
const [file, seconds = 2, seeks = 300] = process.argv.slice(2), d = await loadDemo(false), fd = fs.openSync(file, 'r'), h = Buffer.alloc(8), at = new Map(), size = fs.fstatSync(fd).size;
for (let pos = 0; pos + 8 <= size;) { fs.readSync(fd, h, 0, 8, pos); const n = h.readUInt32LE(4); if (pos + 8 + n <= size) at.set(h.readUInt32LE(0), [pos + 8, n]); pos += 8 + n; }
const last = [...at.keys()].at(-1) / 70;
const wrong = tick => { const [pos, n] = at.get(tick), z = Buffer.alloc(n); fs.readSync(fd, z, 0, n, pos); const g = zlib.inflateRawSync(z), p = d.R.fb; let bad = 0; for (let i = 0; i < p.length; i++) { const v = p[i]; if ((v & 255) !== g[i * 4 + 2] || (v >> 8 & 255) !== g[i * 4 + 1] || (v >> 16 & 255) !== g[i * 4]) bad++; } return bad; };
const STARTS = [0.5, 5, 28.8, 34, 43.5, 47, 50.5, 57, 60, 71.5, 74, 82.2, 84, 86, 90, 92.8, 96, 99.8, 104, 114, 118, 127.8, 131, 134, 138, 141, 145, 149, 153, 157, 161, 165, 168, 171.2, 175, 179, 183.5];
let shown = 0, bad = 0, first = [], all = [];
for (const s of STARTS) {
  if (s + +seconds > last) break;
  let t = s; const cost = []; let c = performance.now(); d.renderAt(t); first.push([performance.now() - c, s]); let n = 0, e = 0;
  while (t < s + +seconds) { const was = d.shown; c = performance.now(); d.play(t, 11, 24); const ms = performance.now() - c; cost.push(ms); if (d.shown !== was && at.has(d.shown)) { n++; const w = wrong(d.shown); if (w) { e++; if (e < 4) console.log(`  play from ${s} s: tick ${d.shown}, ${w} pixels`); } } t += Math.max(1, Math.ceil(ms / 16.67)) / 60; }
  shown += n; bad += e; cost.sort((a, b) => a - b); all.push(...cost); console.log(`play ${String(s).padStart(5)} s: seek ${first.at(-1)[0].toFixed(0).padStart(3)} ms; ${n} pictures compared, ${e} differing; per refresh median ${cost[cost.length >> 1].toFixed(1)}, worst ${cost.at(-1).toFixed(0)} ms`);
}
const ticks = [...at.keys()], N = Math.min(+seeks, ticks.length), times = []; let badSeeks = 0;
for (let i = 0; i < N; i++) { const T = ticks[Math.floor((i * 0.6180339887 % 1) * ticks.length)], c = performance.now(); d.renderAt(T / 70 + 1e-6); times.push([performance.now() - c, T]); const w = wrong(T); if (w) { badSeeks++; console.log(`  seek to tick ${T}: ${w} pixels`); } }
times.sort((a, b) => a[0] - b[0]); console.log(`${shown} pictures while playing, ${bad} differing; ${N} seeks, ${badSeeks} differing, median ${times[N >> 1]?.[0].toFixed(0)} ms, worst ${times.slice(-4).map(([ms, T]) => `${ms.toFixed(0)} ms (tick ${T})`).join(', ')}; memory ${(process.memoryUsage().rss / 1e6).toFixed(0)} MB`);
process.exit(bad + badSeeks ? 1 : 0);
