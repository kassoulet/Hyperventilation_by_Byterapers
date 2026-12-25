// run.js - which run of the original is shown: step = timer ticks per drawn frame, seed = state of the random generator at its start.
// ?fps=70 in the page's address chooses one frame per tick of the 70 Hz timer. Anything else is the default, the reference run of 7 ticks per frame (10 frames a second).
// clock.js and random.js import this file, so the choice is made before either of them computes anything.
const SEED=2968709894,STEP=7,STEPS={70:1};                                   // frames per second in the address -> ticks per frame
const wanted=new URLSearchParams(globalThis.location?.search??'').get('fps');
// globalThis.demoRun={step,seed}: any other run, for the tests in node only (tools/portnode.mjs)
export const RUN=globalThis.demoRun??{step:Object.hasOwn(STEPS,wanted)?STEPS[wanted]:STEP,seed:SEED};
