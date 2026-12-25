// main.js - player: canvas 320x240 shown 4:3 (square pixels in VESA 320x240), music via libopenmpt (chiptune3), pause + seek anywhere.
import {Demo} from './demo.js';
import {CHAPTERS,chapterAt} from './port/scenes.js';
import {RUN} from './port/run.js';
const TEST=new URLSearchParams(location.search).has('test');window.demoTest=TEST;
const $=id=>document.getElementById(id);
$('rate').innerHTML=RUN.step===1?'As on a fast PC, 70 frames a second. <a href="?fps=10">See it at 10 frames a second</a>':'As on a slow PC, 10 frames a second. <a href="?fps=70">See it at 70 frames a second</a>';
const d=new Demo();window.demo=d;
const cvs=$('c'),ctx=cvs.getContext('2d');
// playing = what the user wants; the clock runs when that is set and the music is not loading. music: 'none' until the first Play, then 'loading', then 'ready', or 'failed' (the picture then runs without sound)
let dur=189.5,playing=false,music='none',begun=false,ended=false,tBase=0,wall0=0,cp=null,ac=null,buf=null,seekAt=-1,muted=false,lastDraw=-1,start='';
const BUDGET=11,MOST=24;                                                     // ms per refresh for painting, of 16.7 at 60 Hz; for a moment after a seek, every second refresh will do
const now=()=>performance.now()/1000;
const running=()=>playing&&music!=='loading',cur=()=>running()?Math.min(dur,tBase+(now()-wall0)):tBase;
const fmt=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function draw(t,playing=false){if(t===lastDraw)return;lastDraw=t;if(playing)d.play(t,BUDGET,MOST);else d.renderAt(t);ctx.drawImage(d.cv,0,0);}
// reading outputLatency can freeze the page for good in Firefox, so it is not read there; the picture is then early by that (unmeasured) delay
const FIREFOX=/firefox/i.test(navigator.userAgent),latency=()=>(!FIREFOX&&ac.outputLatency||0)+(ac.baseLatency||0);
// The module and the player's scripts are fetched as soon as the page opens, so that Play starts quickly; the AudioContext may only be created by a click or key.
const MODULE='assets/music/hypermmx.xm',WORKLET='vendor/chiptune3.worklet.js';
const getModule=async()=>{const r=await fetch(MODULE);if(!r.ok)throw new Error(MODULE+': HTTP '+r.status);return r.arrayBuffer();};
const early=getModule().catch(()=>null);import('../vendor/chiptune3.js').catch(()=>{});for(const f of [WORKLET,'vendor/libopenmpt.worklet.js'])fetch(f).catch(()=>{});
const within=(ms,promise,what)=>Promise.race([promise,new Promise((_,no)=>setTimeout(()=>no(new Error(what+': no answer in '+ms/1000+' s')),ms))]);
async function loadMusic(){
  ac=new AudioContext();
  const {ChiptuneJsPlayer}=await import('../vendor/chiptune3.js');
  await ac.audioWorklet.addModule(WORKLET);                                  // chiptune3 does this too, but only logs a failure
  const player=new ChiptuneJsPlayer({context:ac,repeatCount:0,interpolationFilter:8});
  player.gain.connect(ac.destination);   // chiptune3 only routes to the speakers itself when it creates its own context
  await new Promise(ok=>player.onInitialized(ok));
  buf=await early||await getModule();
  await within(10000,new Promise((ok,no)=>{player.onMetadata(ok);player.onError(e=>no(new Error('module player: '+e.type)));player.play(buf);}),'module player');   // the answer to play()
  return player;
}
async function startMusic(){
  music='loading';sync();
  try{cp=await loadMusic();}
  catch(e){console.warn('no music:',e);music='failed';cp=null;ac?.close();ac=null;$('note').textContent='The music could not be loaded. The demo runs without sound.';wall0=now();return;}
  // Everything that happened while loading counts now: the last seek, mute, and whether Play is still wanted
  music='ready';if(!playing)cp.pause();if(muted)cp.setVol(0);cp.setPos(tBase);seekAt=wall0=now();
  // keep visuals locked to the module clock: worklet pos = rendered position, so subtract the output latency to get the heard one;
  // ignore the messages still in flight right after a seek (stale pos)
  cp.onProgress(m=>{if(!playing||now()-seekAt<0.15)return;const p=m.pos-latency();if(Math.abs(p-cur())>0.05){tBase=Math.max(0,p);wall0=now();}});
  cp.onEnded(finish);
}
function finish(){if(!playing)return;playing=false;ended=true;tBase=dur;cp?.pause();sync();}
// CRT option: scanline overlay, one band per canvas row (240), period = k whole device px (no moire); off by default, display only.
const SRC=240,crt=$('crt'),cc=$('crtc'),stage=$('stage');let crtOn=false;
try{crtOn=localStorage.getItem('crt')==='1';}catch(e){}
function layout(){
  const dpr=devicePixelRatio,fs=!!document.fullscreenElement,W=innerWidth,H=innerHeight;
  const availH=(fs?Math.min(H,W*3/4):Math.min(H-170,W*.96*3/4))*dpr,k=Math.floor(availH/SRC);
  const ok=k>=2;cc.disabled=!ok;cc.parentNode.title=ok?'Scanlines (C)':'Window too small for CRT scanlines';
  const on=crtOn&&ok;stage.classList.toggle('crt',on);
  for(const e of [cvs,stage])e.style.width=e.style.height='';
  if(!on){crt.style.display='none';return;}
  const h=k*SRC/dpr,w=h*4/3;
  if(fs){cvs.style.width=w+'px';cvs.style.height=h+'px';}else{stage.style.width=w+'px';stage.style.height=h+'px';}
  const p=k/dpr+'px';
  Object.assign(crt.style,{display:'block',left:cvs.offsetLeft+'px',top:cvs.offsetTop+'px',width:w+'px',height:h+'px',
    background:`radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.12)),linear-gradient(transparent 40%,rgba(0,0,0,.33)) 0 0/100% ${p}`});
}
function setCrt(v){crtOn=v;cc.checked=v;try{localStorage.setItem('crt',v?'1':'0');}catch(e){}layout();}
cc.checked=crtOn;cc.onchange=()=>setCrt(cc.checked);
addEventListener('resize',layout);document.addEventListener('fullscreenchange',layout);
matchMedia('(resolution:'+devicePixelRatio+'dppx)').addEventListener('change',layout,{once:true});
layout();
// Button and the text over the picture: a call to start until the music (or the silent run) has begun
function sync(){
  $('pp').textContent=playing?'Pause':'Play';if(running())begun=true;
  const text=begun||TEST?'':playing?'Loading music...':start;$('go').textContent=text;$('go').style.display=text?'':'none';}
async function play(){
  if(playing)return;
  if(tBase>=dur-0.05)seek(0);
  playing=true;wall0=now();ac?.resume();
  if(music==='none')await startMusic();
  else if(ended){ended=false;cp?.play(buf);cp?.setPos(tBase);}                // the module has run out: start it again
  else if(music==='ready')cp.unpause();
  sync();
}
function pause(){if(!playing)return;tBase=cur();playing=false;cp?.pause();sync();}
function seek(t){t=Math.max(0,Math.min(dur-0.01,t));tBase=t;wall0=seekAt=now();cp?.setPos(t);draw(t);}
function toggle(){playing?pause():play();}
$('pp').onclick=toggle;$('go').onclick=toggle;
$('b10').onclick=()=>seek(cur()-10);$('f10').onclick=()=>seek(cur()+10);
$('fs').onclick=()=>{document.fullscreenElement?document.exitFullscreen():$('stage').requestFullscreen();};
const sk=$('seek');let drag=false;sk.oninput=()=>seek(sk.value/10);sk.onpointerdown=()=>{drag=true;};addEventListener('pointerup',()=>{drag=false;});
cvs.ondblclick=()=>$('fs').click();
addEventListener('keydown',e=>{const k=e.key;const big=e.shiftKey?10:5;
  if(e.target===sk&&(k==='ArrowLeft'||k==='ArrowRight'))e.preventDefault();   // else the range input also steps its own value and re-seeks
  if(k===' '){e.preventDefault();toggle();}else if(k==='ArrowLeft'){seek(cur()-big);}else if(k==='ArrowRight'){seek(cur()+big);}
  else if(k==='ArrowUp'||k==='ArrowDown'){const j=Math.max(0,Math.min(CHAPTERS.length-1,chapterAt(cur())+(k==='ArrowUp'?-1:1)));seek(CHAPTERS[j].t+0.01);}
  else if(k==='Home')seek(0);else if(k==='End')seek(dur-1);else if(k==='f'||k==='F')$('fs').click();
  else if((k==='c'||k==='C')&&!cc.disabled)setCrt(!crtOn);
  else if(k==='m'||k==='M'){muted=!muted;cp&&cp.setVol(muted?0:1);}});
function loop(){const t=cur();if(!drag)sk.value=Math.round(t*10);$('tm').textContent=fmt(t)+' / '+fmt(dur);if(running())draw(t,true);if(music==='failed'&&t>=dur)finish();requestAnimationFrame(loop);}
await d.load(p=>{start='Loading '+Math.round(p*100)+'%';if(music==='none')sync();});
dur=d.xm.length;sk.max=Math.round(dur*10);window.demoReady=true;window.music=()=>music;
start='Click or press Space to start (sound on)';sync();
draw(0);loop();
