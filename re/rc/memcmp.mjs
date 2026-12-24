// memcmp.mjs SNAP N DUMP [MAX]: run N frames of the recompile from SNAP and list the runs of bytes that differ from the emulator's memory (DUMP.json/.bin of ckat.py)
import fs from 'fs'; import { core, R } from './core.mjs';
const [pre, n, dump, max = 40] = process.argv.slice(2); core.load(pre); for (let i = 0; i < +n; i++) core.step();
const j = JSON.parse(fs.readFileSync(dump + '.json')), b = fs.readFileSync(dump + '.bin'); console.log('ticks', core.ticks, j.ticks);
const runs = []; j.pages.forEach((p, i) => { for (let k = 0; k < 4096; k += 4) { const a = p + k, x = b.readUInt32LE(i * 4096 + k), y = R.rd32(a) >>> 0; if (x !== y) { const l = runs.at(-1); if (l && a - l.e <= 16) { l.e = a; l.n++; } else runs.push({ a, e: a, n: 1, x, y }); } } });
const F = new Float32Array(1), U = new Uint32Array(F.buffer), f = v => { U[0] = v; return F[0].toPrecision(6); };
console.log(runs.length, 'runs'); for (const r of runs.filter(r => !(r.a >= 0x3e0000 && r.a < 0x3f0000)).slice(0, +max)) console.log(r.a.toString(16), '-', r.e.toString(16), r.n, 'emu', r.x.toString(16), f(r.x), 'js', r.y.toString(16), f(r.y));
