// fftest.mjs [URL]: the player in headless Firefox over WebDriver BiDi. Without URL it serves web/ on port 8347 itself.
// Checks: pages, images and links; no recompiled code in web/; 4:3 picture; play (clock advances with the music); pause; seeks, with the canvas compared byte for byte with the frame
// tools/portnode.mjs computes in node for the same time; play after a seek; console errors. Own profile and debug port; it stops only the browser it started.
import { spawn } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import http from 'http'; import { loadDemo } from './portnode.mjs';
const WEB = new URL('../web/', import.meta.url).pathname, HTTP = 8347, BIDI = 9347, sleep = ms => new Promise(r => setTimeout(r, ms)); let server = null, url = process.argv[2];
if (!url) {
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp' };
  server = http.createServer((q, r) => { let f = path.join(WEB, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
  await new Promise((ok, ko) => { server.on('error', ko); server.listen(HTTP, '127.0.0.1', ok); }); url = `http://127.0.0.1:${HTTP}/`;
}
const prof = fs.mkdtempSync(path.join(os.homedir(), 'snap/firefox/common/bhyper-test-'));
fs.writeFileSync(path.join(prof, 'user.js'), ['media.autoplay.default", 0', 'media.autoplay.blocking_policy", 0', 'browser.shell.checkDefaultBrowser", false'].map(x => `user_pref("${x});\n`).join(''));
const ff = spawn('firefox', ['--headless', '--no-remote', '--profile', prof, `--remote-debugging-port=${BIDI}`, '--width=1100', '--height=900'], { stdio: 'ignore', detached: true });
const stop = async code => { try { process.kill(-ff.pid, 'SIGTERM'); } catch {} await sleep(2000); try { process.kill(-ff.pid, 'SIGKILL'); } catch {} await sleep(300); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); server?.close(); process.exit(code); };
setTimeout(() => { console.log('FAIL timeout of the whole test'); stop(1); }, 100000).unref();
let ws; for (let i = 0; i < 100 && !ws; i++) { await sleep(300); try { const w = new WebSocket(`ws://127.0.0.1:${BIDI}/session`); await new Promise((ok, ko) => { w.onopen = ok; w.onerror = ko; }); ws = w; } catch {} }
if (!ws) { console.log('FAIL could not connect to firefox'); await stop(1); }
let id = 0, fails = 0; const pend = new Map(), logs = [], check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'log.entryAdded' && d.params.level === 'error') logs.push(d.params.text); };
const send = (method, params = {}) => new Promise(r => { const i = ++id, late = setTimeout(() => { console.log('FAIL no answer to ' + method); stop(1); }, 30000); pend.set(i, d => { clearTimeout(late); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
await send('session.new', { capabilities: {} }); await send('session.subscribe', { events: ['log.entryAdded'] });
const ctx = (await send('browsingContext.getTree')).result.contexts[0].context, nav = u => send('browsingContext.navigate', { context: ctx, url: u, wait: 'complete' });
const ev = async e => { const r = await send('script.evaluate', { expression: e, target: { context: ctx }, awaitPromise: true, resultOwnership: 'none' }); if (r.result?.type === 'exception') console.log('exception', r.result.exceptionDetails.text); return r.result?.result?.value; };
const ready = async () => { for (let i = 0; i < 120; i++) { if (await ev('window.demoReady') === true) return true; await sleep(250); } return false; };
for (const p of ['', 'viewer3d.html', 'writeups/WRITEUP-effects.html', 'writeups/WRITEUP-asm.html']) {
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
check(!logs.length, `console errors: ${logs.length} ${logs.slice(0, 3).join(' | ')}`); console.log(fails ? fails + ' check(s) failed' : 'all checks passed'); await stop(fails ? 1 : 0);
