// randtest.mjs SNAPSHOT : the generator state (0x1067f4) at the start of every frame of the original against web/js/port/random.js. The state advances once per call, so an equal state
// means the same number of calls so far. The snapshot must be the start of the reference run. GEN=./js/hyper.trace.mjs as for enginetest.mjs.
import fs from 'fs';import {core,R} from './core.mjs';import {randomRun} from '../../web/js/port/scenes.js';import {spriteTable} from '../../web/js/port/layer2d.js';
const script=JSON.parse(fs.readFileSync(new URL('../../web/assets/script.json',import.meta.url)));
script.sprites.unshift({id:-1,kind:65537,alpha:0.45,flags:0,v3:1,v4:0,img:'lasit.png',x:0,y:0});script.table=spriteTable(script.sprites);
const run=randomRun(script),dv=new DataView(R.m8.buffer,R.m8.byteOffset);core.load(process.argv[2]);let frames=0,bad=0;
for(let frame=1;frame<=1858;frame++){const state=dv.getUint32(0x1067f4,true);frames++;if(run.states[frame]!==state&&!bad++)console.log('first difference: frame',frame,'original',state,'port',run.states[frame]);core.step();}
console.log(`${frames} frames, ${new Set(run.states).size-1} different states, ${bad} differing`);process.exit(bad?1:0);
