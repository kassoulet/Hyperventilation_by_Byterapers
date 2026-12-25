// seeds.mjs SNAPSHOT CALLBACK FROM TO OUT.json : state of the C library generator (0x1067f4) at every call of a particle emitter's spawn routine CALLBACK (hex) between the ticks FROM and TO,
// as an array indexed by the scene's call number (its tick / 7). GEN=./js/hyper.trace.mjs as for enginetest.mjs. web/assets/pseeds_tv.json: 21670 11053 12040.
import fs from 'fs';import {core,R} from './core.mjs';
const [snap,cb,from,to,out]=process.argv.slice(2),A=parseInt(cb,16),dv=new DataView(R.m8.buffer,R.m8.byteOffset),seeds=[0];
core.load(snap);while(core.ticks<+from)core.step();
globalThis.TR={push(a){if(a===A)seeds.push(dv.getUint32(0x1067f4,true));}};
while(core.ticks<+to)core.step();globalThis.TR=undefined;
fs.writeFileSync(out,JSON.stringify(seeds));console.log(seeds.length-1,'calls');
