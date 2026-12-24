// core.mjs - drives the recompiled HYPER.EXE (js/hyper.gen.mjs on js/x86rt.mjs), one main-loop frame at a time. Offline oracle only.
// Schedule = re/harness.py exactly: at the main-loop spin 0x1d56a, K (7) timer callbacks 0x1de94 run, then the loop renders one frame; MIDASgetPlayStatus
// 0x27fac is answered from re/xm_times.json. A frame boundary = arriving at the spin again; the screen is read there.
import fs from 'fs'; import * as R from './js/x86rt.mjs';
const G = await import(process.env.GEN || './js/hyper.gen.mjs');
export { R, G };
export const FB = 0x20000000, W = 320, H = 240, LOOP = 0x1d56a;
const XM = JSON.parse(fs.readFileSync(new URL('../xm_times.json', import.meta.url))), T = XM.rows.map(r => r[2]);
const SUSP = { susp: 1 };
export const core = { ticks: 0, K: 7, go: false, m8: R.m8,
  load(pre) {   // pre.json + pre.bin from mksnap.py
    const j = JSON.parse(fs.readFileSync(pre + '.json')), b = fs.readFileSync(pre + '.bin');
    j.pages.forEach((p, i) => R.m8.set(b.subarray(i * 4096, i * 4096 + 4096), p));
    const r = j.regs; G.setRegs({ eax: r.EAX | 0, ecx: r.ECX | 0, edx: r.EDX | 0, ebx: r.EBX | 0, esp: r.ESP | 0, ebp: r.EBP | 0, esi: r.ESI | 0, edi: r.EDI | 0 });
    R.setcw(j.cw); R.AR.p = j.arena; core.ticks = j.ticks; R.S.sp = R.STK; return core; },
  step() { core.go = true; try { G.FN[LOOP](); } catch (e) { if (e !== SUSP) throw e; return; } throw new Error('main loop returned'); },   // one frame
  screen() { return R.m8.subarray(FB, FB + W * H * 4); },
};
const FA = []; for (const k in G.FN) FA[+k] = G.FN[k];
R.H.ind = a => { if (a === 0x27fac) return; const f = FA[a]; if (!f) throw new Error('ind to non-function 0x' + (a >>> 0).toString(16)); f(); };
R.H.inp = p => p === 0x3da ? (core.vr = (core.vr | 0) ^ 8) : 0; R.H.out = () => {};
R.H.spin = () => { if (!core.go) throw SUSP; core.go = false;
  R.recentre(); for (let i = 0; i < core.K; i++) { core.ticks++; const r = G.getRegs(); r.esp = (r.esp - 4) | 0; R.wr32(r.esp, LOOP); G.setRegs(r); G.FN[0x1de94](); } };
R.H.status = () => { const r = G.getRegs(), p = R.rd32(r.esp), t = core.ticks / 70; let i = 0, hi = T.length; while (i < hi) { const m = (i + hi) >> 1; if (T[m] <= t) i = m + 1; else hi = m; } i = Math.max(0, i - 1);
  const w = XM.rows[i]; R.wr32(p, w[0]); R.wr32(p + 4, XM.orders[w[0]]); R.wr32(p + 8, w[1]); r.eax = 0; G.setRegs(r); };
R.H.int86 = () => { const r = G.getRegs(), i = r.edx, o = r.ebx;   // Watcom int86x: only DPMI 0300h with the VBE calls of the page flip; answered 'supported' like emucore.py
  if (r.eax === 0x31 && R.rd16(i) === 0x300 && (R.rd32(i + 4) & 255) === 0x10) R.wr16(R.rd32(i + 20) + 28, 0x4f); else throw new Error('int86 ' + r.eax.toString(16) + ' ax=' + R.rd16(i).toString(16));
  for (let k = 0; k < 24; k += 4) R.wr32(o + k, R.rd32(i + k)); R.wr32(o + 24, 0); r.eax = R.rd32(o); G.setRegs(r); };
R.H.dos = () => { const r = G.getRegs(), ah = (r.eax >> 8) & 255;   // int 21h calls made after the boot, as emucore.py answers them
  if (ah === 0x25 || ah === 0x35) throw new Error('demo end (shutdown code restores the interrupt vectors)');
  if (ah === 0x40) { const s = Buffer.from(R.m8.subarray(r.edx, r.edx + r.ecx)).toString('latin1'); (core.log ||= []).push(s); if (process.env.V) console.log('WRITE', r.ebx, s); r.eax = r.ecx; }
  else if (ah === 0x4c) throw new Error('EXIT ' + (r.eax & 255)); else throw new Error('int21 ' + ah.toString(16)); G.setRegs(r); };
