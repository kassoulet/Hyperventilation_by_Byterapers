// [FPS=10] pace.mjs [URL]: how evenly the player draws in headless Firefox. Without URL it serves web/ on port 8348 itself. FPS=10: the player's ?fps=10 option. Run it with nothing else heavy on the machine.
// In every scene: seek, then the gaps between screen refreshes during the first 0.7 s after the seek (first) and the following 3 s. The player draws in the refresh callback, so a slow
// picture shows as a long gap. The player may also leave a picture standing while it prepares others, so the pictures that really changed are counted too, with the longest wait for one. Fails when more than 2% of the later gaps of a scene are over 40 ms.
import { spawn } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import http from 'http';
const WEB = new URL('../web/', import.meta.url).pathname, HTTP = 8348, BIDI = 9348, sleep = ms => new Promise(r => setTimeout(r, ms)); let server = null, url = process.argv[2];
if (!url) {
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp' };
  server = http.createServer((q, r) => { let f = path.join(WEB, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
  await new Promise((ok, ko) => { server.on('error', ko); server.listen(HTTP, '127.0.0.1', ok); }); url = `http://127.0.0.1:${HTTP}/`;
}
const prof = fs.mkdtempSync(path.join(os.homedir(), 'snap/firefox/common/bhyper-pace-'));
fs.writeFileSync(path.join(prof, 'user.js'), ['media.autoplay.default", 0', 'media.volume_scale", "0.0"', 'media.autoplay.blocking_policy", 0', 'browser.shell.checkDefaultBrowser", false'].map(x => `user_pref("${x});\n`).join(''));
const ff = spawn('firefox', ['--headless', '--no-remote', '--profile', prof, `--remote-debugging-port=${BIDI}`, '--width=1100', '--height=900'], { stdio: 'ignore', detached: true });
const stop = async code => { try { process.kill(-ff.pid, 'SIGTERM'); } catch {} await sleep(2000); try { process.kill(-ff.pid, 'SIGKILL'); } catch {} await sleep(300); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); server?.close(); process.exit(code); };
setTimeout(() => { console.log('FAIL timeout of the whole test'); stop(1); }, 150000).unref();
let ws; for (let i = 0; i < 100 && !ws; i++) { await sleep(300); try { const w = new WebSocket(`ws://127.0.0.1:${BIDI}/session`); await new Promise((ok, ko) => { w.onopen = ok; w.onerror = ko; }); ws = w; } catch {} }
if (!ws) { console.log('FAIL could not connect to firefox'); await stop(1); }
let id = 0, fails = 0; const pend = new Map(), logs = [], check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'log.entryAdded' && d.params.level === 'error') logs.push(d.params.text); };
const send = (method, params = {}) => new Promise(r => { const i = ++id, late = setTimeout(() => { console.log('FAIL no answer to ' + method); stop(1); }, 30000); pend.set(i, d => { clearTimeout(late); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
await send('session.new', { capabilities: {} }); await send('session.subscribe', { events: ['log.entryAdded'] });
const ctx = (await send('browsingContext.getTree')).result.contexts[0].context, nav = u => send('browsingContext.navigate', { context: ctx, url: u, wait: 'complete' });
const ev = async e => { const r = await send('script.evaluate', { expression: e, target: { context: ctx }, awaitPromise: true, resultOwnership: 'none' }); if (r.result?.type === 'exception') console.log('exception', r.result.exceptionDetails.text); return r.result?.result?.value; };
const ready = async () => { for (let i = 0; i < 120; i++) { if (await ev('window.demoReady') === true) return true; await sleep(250); } return false; };

await nav(url + (process.env.FPS ? '?fps=' + process.env.FPS : '')); check(await ready(), 'player ready'); await ev("document.getElementById('go').click()"); await sleep(2500);
const gaps = (from, ms) => ev(`new Promise(r=>{const g=[],p=[];let a=performance.now(),s=a,c=a,was=-1;${from}(function f(){const n=performance.now();g.push(n-a);a=n;if(demo.shown!==was){was=demo.shown;p.push(n-c);c=n;}if(n-s<${ms})requestAnimationFrame(f);else{p.push(n-c);p.sort((x,y)=>x-y);g.sort((x,y)=>x-y);r(JSON.stringify({g,p}))}})()})`).then(JSON.parse);
for (const [n, t] of [['space', 5], ['lava', 34], ['room', 45], ['portrait', 52], ['blob', 60], ['hallu', 74], ['piikit', 83.2], ['hallu2', 88], ['piikit2', 94.5], ['metaballs', 104], ['photos', 118], ['swirl 1', 129], ['swirl 2', 134], ['halftone', 137.5], ['swirl 3', 140.5], ['balls', 144], ['balls 2', 152], ['tv', 160], ['tv late', 167], ['flesh', 175], ['flesh late', 181]]) {
  const { g: first, p: early } = await gaps(`{const s=document.getElementById('seek');s.value=${t * 10};s.dispatchEvent(new Event('input'))}`, 700), { g, p } = await gaps('', 3000), slow = g.filter(x => x > 40).length;
  check(slow <= g.length * 0.02, `${n.padEnd(10)} ${(g.length / 3).toFixed(0)} refreshes/s, median ${g[g.length >> 1].toFixed(0)} ms, 95% ${g[Math.floor(g.length * 0.95)].toFixed(0)}, worst ${g.at(-1).toFixed(0)}, over 40 ms ${slow}/${g.length}; first: ${first.filter(x => x > 40).length} over 40, worst ${first.at(-1).toFixed(0)}; new pictures ${early.length - 1} in the first 0.7 s, longest wait ${early.at(-1).toFixed(0)} ms; then ${((p.length - 1) / 3).toFixed(0)}/s, ${p.at(-1).toFixed(0)} ms`);
}
check(!logs.length, `console errors: ${logs.length} ${logs.slice(0, 3).join(' | ')}`); console.log('load average during the run ' + fs.readFileSync('/proc/loadavg', 'utf8').slice(0, 14)); console.log(fails ? fails + ' check(s) failed' : 'all checks passed'); await stop(fails ? 1 : 0);
