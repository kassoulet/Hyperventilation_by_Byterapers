// portnode.mjs: run the player's renderer (web/js/demo.js) in node: just enough of document/fetch/Image for Demo.load() and renderAt(). No browser needed.
import fs from 'fs'; import zlib from 'zlib'; import { fileURLToPath } from 'url'; import { Worker, isMainThread, workerData, parentPort } from 'worker_threads';
globalThis.demoRun = { step: +(process.env.STEP || 7), seed: +(process.env.SEED || 2968709894), balls: +process.env.BALLS || undefined };   // the tools use the first reference run, 7 ticks per frame, unless STEP says otherwise (the page's default is 1). Must be set before web/js/port/run.js is loaded: import this file first
if (!isMainThread && workerData?.run) globalThis.demoRun = workerData.run;                                // see framesOf()
const WEB = fileURLToPath(new URL('../web/', import.meta.url));
export function decodePNG(b) {   // 8-bit PNGs, any colour type, no interlace -> RGBA (like the browser, without colour management)
  let o = 8, w, h, depth, ct, il, pal, trns; const id = [];
  while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n); o += 12 + n;
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; ct = d[9]; il = d[12]; } else if (t === 'PLTE') pal = d; else if (t === 'tRNS') trns = d; else if (t === 'IDAT') id.push(d); else if (t === 'IEND') break; }
  if (il || depth > 8) throw new Error('png depth ' + depth + ' interlace ' + il);
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct], bpp = Math.max(1, ch * depth >> 3), st = Math.ceil(w * ch * depth / 8), r = zlib.inflateSync(Buffer.concat(id)), q = new Uint8Array(st * h), out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) { const f = r[y * (st + 1)]; for (let x = 0; x < st; x++) { const a = x >= bpp ? q[y * st + x - bpp] : 0, u = y ? q[(y - 1) * st + x] : 0, c = y && x >= bpp ? q[(y - 1) * st + x - bpp] : 0, p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c);
      q[y * st + x] = r[y * (st + 1) + 1 + x] + [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][f]; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; let v; if (depth < 8) { v = (q[y * st + (x * depth >> 3)] >> (8 - depth - (x * depth & 7))) & ((1 << depth) - 1); if (ct === 0) v = v * 255 / ((1 << depth) - 1); } else v = q[y * st + x * ch];
    const k = y * st + x * ch; if (ct === 3) { out[i] = pal[v * 3]; out[i + 1] = pal[v * 3 + 1]; out[i + 2] = pal[v * 3 + 2]; out[i + 3] = trns && v < trns.length ? trns[v] : 255; } else if (ch < 3) { out[i] = out[i + 1] = out[i + 2] = v; out[i + 3] = ch === 2 ? q[k + 1] : 255; } else { out[i] = q[k]; out[i + 1] = q[k + 1]; out[i + 2] = q[k + 2]; out[i + 3] = ch === 4 ? q[k + 3] : 255; } }
  return { width: w, height: h, data: out };
}
const ctxOf = c => ({ drawImage(im) { c.im = im; }, getImageData() { return c.im.png; }, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} });
globalThis.window = globalThis; globalThis.document = { createElement: () => { const c = {}; c.getContext = () => ctxOf(c); return c; } };
globalThis.Image = class { async decode() { this.png = decodePNG(fs.readFileSync(WEB + this.src)); this.width = this.png.width; this.height = this.png.height; } };
const netFetch = globalThis.fetch;
globalThis.fetch = async u => { if (/^https?:/.test(u)) return netFetch(u); const b = fs.readFileSync(WEB + u); return { json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
export async function loadDemo(test = false) { globalThis.demoTest = test; const { Demo } = await import('../web/js/demo.js'), d = new Demo(); await d.load(); return d; }
// The pictures (320x240 RGBA) at the given times of another run {step, seed}, drawn in a worker: the run is fixed when the port's files are loaded, so one thread cannot hold two
export const framesOf = (run, times) => new Promise((ok, ko) => { const w = new Worker(new URL(import.meta.url), { workerData: { run, times } }); w.once('message', m => ok(m.map(b => Buffer.from(b)))); w.once('error', ko); });
if (!isMainThread && workerData?.run) { const d = await loadDemo(false); parentPort.postMessage(workerData.times.map(t => { d.renderAt(t); return Buffer.from(d.R.fb.buffer.slice(d.R.fb.byteOffset, d.R.fb.byteOffset + d.R.fb.byteLength)); })); }
