// run.js - which run of the original is shown: step = timer ticks per drawn frame, seed = state of the random generator at its start.
// Default: one frame per tick of the 70 Hz timer, what the original does on a PC that keeps up. ?fps=10 in the page's address chooses 7 ticks per frame, the first reference run. Other values are ignored.
// ?test=1 (page 0 of the original's three pages, for the tools) belongs to that first run too.
// clock.js and random.js import this file, so the choice is made before either of them computes anything.
const SEED=2968709894,STEPS={70:1,10:7};                                     // frames per second in the address -> ticks per frame
const query=new URLSearchParams(globalThis.location?.search??''),wanted=query.get('fps'),usual=query.has('test')?10:70;
// balls = steps per second of the balls in the flesh scene. The original moves them one step per drawn frame, so at 70 frames a second they race. The default run moves them at the speed they have
// at 10 frames a second, a choice and not the original's behaviour; ?balls=N (1 to 70) sets another speed, ?balls=70 is the original's motion at 70. undefined: one step per frame, as the original.
const STEPS_PER_SECOND=10,step=STEPS[Object.hasOwn(STEPS,wanted)?wanted:usual],asked=Number(query.get('balls'));
const balls=step>1?undefined:asked===70?undefined:asked>=1&&asked<70?asked:STEPS_PER_SECOND;
// globalThis.demoRun={step,seed,balls}: any other run, for the tests in node only (tools/portnode.mjs)
export const RUN=globalThis.demoRun??{step,seed:SEED,balls};
