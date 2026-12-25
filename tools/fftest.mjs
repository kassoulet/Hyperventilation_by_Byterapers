// fftest.mjs [URL]: the player in headless Firefox over WebDriver BiDi. Without URL it serves web/ on port 8347 itself.
// Checks: pages, images and links; no recompiled code in web/; 4:3 picture; play (clock advances with the music); pause; seeks, with the canvas compared byte for byte with the frame
// tools/portnode.mjs computes in node for the same time; play after a seek; the default run and ?fps=10, the same way; console errors. Own profile and debug port; it stops only the browser it started.
import { spawn } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import http from 'http';
process.env.STEP = '1'; process.env.BALLS = '10'; const { loadDemo, framesOf } = await import('./portnode.mjs');   // the page's default run
const WEB = new URL('../web/', import.meta.url).pathname, HTTP = 8347, BIDI = 9347, sleep = ms => new Promise(r => setTimeout(r, ms)); let server = null, url = process.argv[2];
if (!url) {
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp' };
  server = http.createServer((q, r) => { let f = path.join(WEB, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
  await new Promise((ok, ko) => { server.on('error', ko); server.listen(HTTP, '127.0.0.1', ok); }); url = `http://127.0.0.1:${HTTP}/`;
}
// the tested site again on port 8349, with trouble for the music: /late/ holds the module back until 6 s after its first request, /missing/ answers 404 for it
const TROUBLE = 8349; let release = () => {}, held = Promise.resolve();   // late: the module is held back until the test calls release(), however long the page takes to load
const proxy = http.createServer(async (q, r) => { const [, mode, file] = /^\/(late|missing)\/(.*)$/.exec(q.url) || []; if (!mode) { r.writeHead(404); r.end(); return; }
  if (file.endsWith('.xm')) { if (mode === 'missing') { r.writeHead(404); r.end(); return; } await held; }
  try { const a = await fetch(url + file), b = Buffer.from(await a.arrayBuffer()); r.writeHead(a.status, { 'content-type': a.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); } catch { r.writeHead(502); r.end(); } });
await new Promise((ok, ko) => { proxy.on('error', ko); proxy.listen(TROUBLE, '127.0.0.1', ok); });
const prof = fs.mkdtempSync(path.join(os.homedir(), 'snap/firefox/common/bhyper-test-'));
fs.writeFileSync(path.join(prof, 'user.js'), ['media.autoplay.default", 0', 'media.volume_scale", "0.0"', 'media.autoplay.blocking_policy", 0', 'browser.shell.checkDefaultBrowser", false'].map(x => `user_pref("${x});\n`).join(''));
const ff = spawn('firefox', ['--headless', '--no-remote', '--profile', prof, `--remote-debugging-port=${BIDI}`, '--width=1100', '--height=900'], { stdio: 'ignore', detached: true });
const stop = async code => { try { process.kill(-ff.pid, 'SIGTERM'); } catch {} await sleep(2000); try { process.kill(-ff.pid, 'SIGKILL'); } catch {} await sleep(300); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); server?.close(); proxy.close(); process.exit(code); };
setTimeout(() => { console.log('FAIL timeout of the whole test'); stop(1); }, 220000).unref();
let ws; for (let i = 0; i < 100 && !ws; i++) { await sleep(300); try { const w = new WebSocket(`ws://127.0.0.1:${BIDI}/session`); await new Promise((ok, ko) => { w.onopen = ok; w.onerror = ko; }); ws = w; } catch {} }
if (!ws) { console.log('FAIL could not connect to firefox'); await stop(1); }
let id = 0, fails = 0; const pend = new Map(), logs = [], check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'log.entryAdded' && d.params.level === 'error') logs.push(d.params.text); };
const send = (method, params = {}) => new Promise(r => { const i = ++id, late = setTimeout(() => { console.log('FAIL no answer to ' + method); stop(1); }, 30000); pend.set(i, d => { clearTimeout(late); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
await send('session.new', { capabilities: {} }); await send('session.subscribe', { events: ['log.entryAdded'] });
const ctx = (await send('browsingContext.getTree')).result.contexts[0].context, nav = u => send('browsingContext.navigate', { context: ctx, url: u, wait: 'complete' });
const ev = async e => { const r = await send('script.evaluate', { expression: e, target: { context: ctx }, awaitPromise: true, resultOwnership: 'none' }); if (r.result?.type === 'exception') console.log('exception', r.result.exceptionDetails.text); return r.result?.result?.value; };
const ready = async () => { for (let i = 0; i < 120; i++) { if (await ev('window.demoReady') === true) return true; await sleep(250); } return false; };
for (const p of ['', 'about.html', 'porting.html', 'viewer3d.html', 'writeups/WRITEUP-effects.html', 'writeups/WRITEUP-asm.html']) {
  const http = await fetch(url + p).then(x => x.status).catch(() => 0); check(http === 200, `${p || 'index'}: HTTP ${http}`); await nav(url + p); if (!p) await ready();
  // the 3D viewer fetches its meshes after the load event; leaving the page before that ends makes Firefox report "NetworkError when attempting to fetch resource"
  if (p === 'viewer3d.html') { let n = 0; for (let i = 0; i < 80 && !(n = await ev("document.getElementById('scene').options.length")); i++) await sleep(250); check(n > 0, `viewer3d.html: ${n} scenes loaded`); }
  await ev("Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode().catch(()=>0)}))");
  const o = JSON.parse(await ev("JSON.stringify({n:document.images.length,broken:[...document.images].filter(i=>!i.naturalWidth).map(i=>i.src),links:[...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).filter(h=>!/^(https?:|#|mailto)/.test(h))})")), bad = [];
  for (const h of new Set(o.links)) { const s = await fetch(new URL(h, url + p)).then(x => x.status).catch(() => 0); if (s !== 200) bad.push(h); }
  check(!o.broken.length && !bad.length, `${p || 'index'}: ${o.n} images, ${o.links.length} local links ${[...o.broken, ...bad].join(' ')}`);
}
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
check(!walk(WEB).some(f => /gen\.mjs|x86rt/.test(f) || /\.(m?js|html|json)$/.test(f) && !/libopenmpt/.test(f) && /gen\.mjs|x86rt/.test(fs.readFileSync(f, 'utf8'))), 'web/ ships no recompiled code');
await nav(url); check(await ready(), 'player ready'); const ar = await ev("(()=>{const b=document.getElementById('c').getBoundingClientRect();return b.width/b.height})()"); check(Math.abs(ar - 4 / 3) < 0.01, 'aspect ' + ar.toFixed(3));
const clock = async () => { const m = /(\d+):(\d+)/.exec(await ev("document.getElementById('tm').textContent")); return +m[1] * 60 + +m[2]; }, click = i => ev(`document.getElementById('${i}').click()`);
const seek = t => ev(`(()=>{const s=document.getElementById('seek');s.value=${Math.round(t * 10)};s.dispatchEvent(new Event('input'))})()`);
await click('go'); await sleep(5000); const a = await clock(); check(a >= 3 && a <= 6, `play: clock ${a} s after 5 s`); await click('pp'); await sleep(200); const b = await clock(); await sleep(1500); check(await clock() === b, 'pause holds the clock');
const d = await loadDemo(false); let bad = 0; const T = [0.9, 10, 22.3, 30.2, 35.7, 44.2, 33.7, 44.4, 48, 50.9, 55, 65, 72.6, 80, 85, 84.6, 88, 96, 105, 115.1, 120.4, 127, 118, 130, 133.5, 138.2, 141, 148.5, 146, 144.2, 153, 160, 180, 137.3];
for (const t of T) {
  await seek(t); await sleep(120); const s = await ev("(()=>{const d=document.getElementById('c').getContext('2d').getImageData(0,0,320,240).data;let s='';for(let i=0;i<d.length;i+=8192)s+=String.fromCharCode(...d.subarray(i,i+8192));return btoa(s)})()"), g = Buffer.from(s, 'base64');
  d.renderAt(Math.round(t * 10) / 10); const w = Buffer.from(d.R.fb.buffer, d.R.fb.byteOffset, d.R.fb.byteLength); let n = 0; for (let i = 0; i < w.length; i++) if (w[i] !== g[i]) n++; if (n) { bad++; console.log(`     seek ${t}: ${n} differing bytes`); }
}
check(!bad, `${T.length - bad}/${T.length} seeks: canvas = the frame computed in node`);
await click('pp'); await seek(116); await sleep(3000); const e = await clock(); check(e >= 118 && e <= 120, `play after a seek to 116 s: clock ${e} s after 3 s`);
await click('pp');
// the run at 70 frames a second is the default, also for unknown values; ?fps=10: the run at 7 ticks per frame
const step = () => ev("import('./js/port/clock.js').then(m=>m.EVENT_GRID)"), grab = "(()=>{const d=document.getElementById('c').getContext('2d').getImageData(0,0,320,240).data;let s='';for(let i=0;i<d.length;i+=8192)s+=String.fromCharCode(...d.subarray(i,i+8192));return demo.shown+' '+btoa(s)})()";
const picture = async () => { const [tick, s] = (await ev(grab)).split(' '); return { tick: +tick, pixels: Buffer.from(s, 'base64') }; };
for (const q of ['?fps=71', '?fps=constructor', '?fps=']) { await nav(url + q); const ok = await ready() && await step() === 1; await seek(83.5); await sleep(120); d.renderAt(83.5); check(ok && Buffer.compare((await picture()).pixels, Buffer.from(d.R.fb.buffer, d.R.fb.byteOffset, d.R.fb.byteLength)) === 0, `${q}: the default run`); }
for (const [q, ticks, other] of [['', 1, '?fps=10'], ['?fps=70', 1, '?fps=10'], ['?fps=10', 7, '?fps=70']]) {
  const name = q || 'no option'; await nav(url + q); check(await ready() && await step() === ticks, `${name}: player ready, ${ticks} tick(s) per frame`);
  check(await ev("document.querySelector('#rate a').getAttribute('href')") === other, `${name}: link to ${other}`); if (q === '?fps=70') continue;
  const got = [], sought = [5, 44.2, 47, 57, 60, 73, 84, 99.9, 104, 116, 131, 145, 160.5, 170, 175, 185, 94];
  for (const t of sought) { await seek(t); await sleep(400); got.push(await picture()); }
  await click('go'); await sleep(2500); for (const t of [43.8, 82.6, 95, 118, 135, 158, 170, 182]) { await seek(t); for (const ms of [250, 700]) { await sleep(ms); got.push(await picture()); } }
  { const c = await clock(); check(c >= 182 && c <= 184, `${name}: play after a seek to 182 s: clock ${c} s after 1 s`); }
  const right = await framesOf({ step: ticks, seed: 2968709894, balls: ticks === 1 ? 10 : undefined }, got.map(g => g.tick / 70 + 1e-6)), equal = got.map((g, i) => Buffer.compare(g.pixels, right[i]) === 0), count = l => l.filter(x => x).length, n = sought.length;
  got.forEach((g, i) => { if (!equal[i]) console.log(`     tick ${g.tick} differs (${i < n ? 'seek' : 'playing'})`); });
  check(got.slice(0, n).every((g, i) => g.tick === Math.floor(sought[i] * 70 + 1e-4)) && count(equal.slice(0, n)) === n, `${name}: ${count(equal.slice(0, n))}/${n} seeks: canvas = the frame computed in node`);
  check(count(equal.slice(n)) === got.length - n, `${name}: ${count(equal.slice(n))}/${got.length - n} pictures taken while playing = the frame computed in node`);
}
// slow and missing music
const text = i => ev(`document.getElementById('${i}').textContent`), sound = () => ev('window.music()'), trouble = async mode => { release(); held = new Promise(ok => { release = ok; }); const from = Date.now(); await nav(`http://127.0.0.1:${TROUBLE}/${mode}/`); const ok = await ready(); console.log(`     ${mode}: page ready after ${((Date.now() - from) / 1000).toFixed(1)} s`); return ok; };
const until = async (f, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await f()) return true; return false; };
check(await trouble('late') && await sound() === 'none', 'late music: player ready before the module has arrived');
await click('go'); await sleep(500); check(await text('go') === 'Loading music...' && await clock() === 0 && await text('pp') === 'Pause', 'late music: "Loading music..." shown, clock waits');
await seek(60); await sleep(300); check(await clock() === 60 && await sound() === 'loading', 'late music: seek to 60 s while loading');
await click('pp'); await sleep(200); check(await text('pp') === 'Play' && await text('go') !== 'Loading music...', 'late music: second press cancels the start');
await click('go'); await click('go'); await click('go'); check(await text('pp') === 'Pause', 'late music: three more presses, start wanted again');
release(); check(await until(async () => await sound() === 'ready', 9000), 'late music: arrived'); await sleep(3000);
{ const c = await clock(), v = await ev("document.getElementById('go').style.display"); check(c >= 62 && c <= 64 && v === 'none', `late music: starts at the seek, clock ${c} s after 3 s`); }
await click('pp'); await sleep(200); { const c = await clock(); await sleep(1000); check(await clock() === c, 'late music: pause holds the clock'); }
await trouble('late'); await click('go'); await sleep(200); await click('go'); release(); check(await until(async () => await sound() === 'ready', 9000), 'cancelled start: music arrives'); await sleep(1500);
check(await clock() === 0 && await text('pp') === 'Play' && await text('go') !== '', 'cancelled start: nothing plays'); await click('go'); await sleep(3000); { const c = await clock(); check(c >= 2 && c <= 4, `cancelled start: plays when pressed again, clock ${c} s after 3 s`); }
await trouble('missing'); await seek(30); await click('go'); await sleep(3000); { const c = await clock(); check(c >= 31 && c <= 34 && await sound() === 'failed' && /without sound/.test(await text('note')), `missing music: said so, picture runs from the seek, clock ${c} s after 3 s`); }
await click('pp'); await sleep(200); { const c = await clock(); await sleep(1000); check(await clock() === c, 'missing music: pause holds the clock'); }
await seek(188); await click('pp'); check(await until(async () => await text('pp') === 'Play', 6000), 'missing music: stops at the end'); await click('pp'); await sleep(2000); { const c = await clock(); check(c >= 1 && c <= 3, `missing music: Play at the end starts again, clock ${c} s`); }
check(!logs.length, `console errors: ${logs.length} ${logs.slice(0, 3).join(' | ')}`); console.log(fails ? fails + ' check(s) failed' : 'all checks passed'); await stop(fails ? 1 : 0);
