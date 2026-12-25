// playtest.mjs: Demo.play() after a seek, at 60 refreshes a second in simulated time. Every picture it shows must be the one renderAt() paints in a second player (0 differing bytes).
// Per start: pictures shown and left out in 120 refreshes, last refresh that was not up to date, cost per refresh.
import { loadDemo } from './portnode.mjs';
const d = await loadDemo(false), e = await loadDemo(false), bytes = x => Buffer.from(x.R.fb.buffer, x.R.fb.byteOffset, x.R.fb.byteLength); let bad = 0, n = 0;
for (const s of [82.5, 83.3, 84, 93.3, 94.5, 97, 99.5, 100.3, 157.6, 158.5, 160, 163, 165.5, 168, 170, 171.7]) {
  d.renderAt(s); let t = s, worst = 0, sum = 0, shown = 0, late = 0;
  for (let k = 0; k < 120; k++) {
    const was = d.shown, c = performance.now(); d.play(t, 11, 24); const ms = performance.now() - c; sum += ms; worst = Math.max(worst, ms);
    if (d.shown !== was) { shown++; n++; e.renderAt(d.shown / 70 + 1e-6); if (Buffer.compare(bytes(d), bytes(e))) { bad++; console.log('differs: start', s, 'tick', d.shown); } }
    if (d.shown !== Math.floor(t * 70 + 1e-4)) late = k; t += Math.max(1, Math.ceil(ms / 16.67)) / 60;
  }
  console.log(`from ${s} s: ${shown} shown, ${120 - shown} left out, last late refresh ${late}, worst ${worst.toFixed(0)} ms, mean ${(sum / 120).toFixed(1)} ms`);
}
console.log(`${n} pictures compared, ${bad} differing`); process.exit(bad ? 1 : 0);
