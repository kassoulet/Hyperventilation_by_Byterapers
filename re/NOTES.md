# Function / data map (linear addresses in mem_clean.bin)
entry 0x2bbf8 (jmp 0x2bc70 = Watcom _cstart; WATCOM string 0x2bbfa) - code object 0x1b000-0x70000, data 0x100000, bss 0x10eb50-0x21eebc
- 0x1d0xx main (init, MIDAS init, video-mode menu 0x1d378, scene init calls 0x1d1b5..0x1d2f5, main loop 0x1d56a)
- scene init functions: 0x2359c meta textures, 0x22030 ?, 0x2109c morph.3ds, 0x1eea0 0room3, 0x20dd0 space2, 0x1f13c piikit2, 0x1e390 hallu, 0x1fe00 ?, 0x21af4 ?, 0x23270 ?, 0x25020 morph.3ds, 0x25540 morph2, 0x2427c meta1, 0x249d0 dmoykk2, 0x21350 tvfin, 0x24c90 ball2, 0x25b60 ?
- 0x1de94 70 Hz tick callback; 0x1dd2c music sync callback; 0x1de80 pre-VR callback
- script table 0x104aa0 (28 B records, 168), dispatcher jump table 0x1d024; sprite table 0x105dfc (36 B x 43); sprite command switch 0x222c4 (table 0x22290)
- render callbacks: 0x20f68 space, 0x23528 tunnel, 0x1f040 room, 0x24bac blob, 0x1e7d8 hallu, 0x1f45c piikit, 0x24578 metaballs, 0x20bc4 photos
- rasteriser: 0x5a25d span driver, 0x5a574 8-bit mapper inner loop, 0x5bd07 32-bit mapper, 0x5b8fc patch dispatcher, shade LUT 0x149a18; matrix code 0x202a4
- 3DS scene loader 0x2bf23, bitmap loader 0x49ee4 (bump 0x4a208), texture object ctor 0x364e0; bzip archive 0x26cb0 ('hyper.dat'); MIDAS 0x27xxx-0x28xxx, 0x3b0xx timer
- malloc 0x4194a, sbrk 0x52caf, InitRtns 0x44ad8 (table 0x10e7be, 6-byte entries)

# Lava tunnel oracle (0x23528), exact
`re/tun_oracle.py OUT.npz [T0] [N]` (run with a python that has unicorn+capstone, cwd re/): hooks the callback 0x23528 (entry, after the cell filler at 0x2354b, ret at 0x2357d) and stores per call the scene tick [0x10eb9c], grid (0x12d41c), shade array (0x12c374),
index texture, shade LUT ([0x21b314], 64 rows x 256 x BGR0), the 8-bit surface and the screens of the following frames. Findings: grid 0x23350 = 3 attractors, x87 single/chop (as 0x25738); shade starts at 4194303.0, f=(r2+500+5000)/15000, no clamp;
LUT[row][texel] = palette*row>>6 (the morph2 scene's LUT is >>7); surface+shade+LUT reproduces the screen with 0.0 error. The screen only changes every 21 ticks (the render of tick 14+21n is shown for 3 frames), which the port's test mode models.
`web/js/scenes.js` `lavaGrid`/`lavaTunnel` replace the float approximation (and its empirical gamma 1.45, now dead code for this scene). Also: flash (script command 7) uses the same fader as fade_to_color with alpha 255 -> 0 (fits the 30.3-30.5 s frames exactly).
Fresh-frame measurement: `re/golden.py OUT T0 T1 STEP` at times not used for fitting (e.g. 0.5+5k s): 3.8/255 mean, outliers listed in README.
Open: room-scene intro white fade (44.3-46 s, code-driven by 0x1e1d0/0x1eebc, alpha roughly 203,90,50,40,31,11,4 /255 at 44.4,44.7,...), morph2 background phase at 140.1-140.6 s (original one 7-tick frame behind the port), swirl 135.5 s, the remaining tunnel-style scene 128.6-132.7 (swirl1, float model).

# Session 2026-12-24: offline oracle, displayed frames, exact 2D layer and five scenes
Paths: S=~/tmp/claude/bhyper-agent, CAP="MEMCAP=3G sh ../../kkowboyf/tools/capped.sh" (from the repo root; in re/rc the path is ../../../../kkowboyf/tools/capped.sh).
**Oracle.** `re/goldall.py $S/gold` runs the original in Unicorn from boot to its own exit (tick 13013, about 390 s) and stores page 0 at each of the 1858 frame boundaries plus checkpoints every 20 s. `sh re/rc/gen.sh` makes the static recompile `re/rc/js/hyper.gen.mjs` (git-ignored). `node chk.mjs $S/rc/s0 2000` in re/rc: 1858 exact, 0 differ (36 s). `node re/rc/frames.mjs $S/rc/s0 $S/shown.bin` writes the frames really displayed.
Limits of the oracle: pages 1-2 were not compared with the emulator separately; the program leaks x87 stack slots, the emulator's stack wraps without the NaN a real FPU gives on overflow, so the reference is "the demo under Unicorn", not a real PC. Runs with K=7 ticks per frame.
**Traps in the recompile**: rounding control is toward zero with 24-bit precision (CW 0x1c7f); fnstsw needs the TOP bits; flags live across ret/call (0x5b89c tests jle after a call); operands patched at run time in the mappers; indirect mapper entries in 0x10dbcc/0x10dc0c.
**Three pages**: VBE 4F07h at 0x424fc. The "21-tick ring" of the test mode is page 0 of 3. Fitted lags (FD, BLO, FLIPS) compensated for it; the normal player no longer uses FD/BLO outside the balls scene.
**Baseline** (`$CAP node tools/portcmp.mjs $S/shown.bin normal`): 0/1858 exact, mean 9.070. After: 408/1858, mean 4.588. Test mode against page 0 (`$S/gold/frames.bin test`): 47/1858, 5.452 -> 374/1858, 3.726.
**2D layer** (`web/js/port/clock.js`, `layer2d.js`): sprite table base 0x105dec (the script dump starts 0x10 bytes late, hence its "one record behind" columns); a record at song time t acts at tick 7*ceil((70t+7)/7), after that frame's render; node list drawn oldest first (0x22a48); photo fades 0x22fa8/0x23070; fader modes 6/7; rectangle 0x42738 with span (size-0.5) texels; grey blitters use the palette index, not the PNG colour (PNG palettes have r = index+1 in places); table 0x149a18 has 64 rows and is followed by a 32-row table, reached when the flicker goes above 1.
**Blur**: 1/n is chopped, in the row and in the border table 0x16a218. **Flash** 0x296fc: [obj+0x10] = 255 at ticks 3101, 5075, 9002, times pow(base, dt) per flip, added above 2.
**Swirl** grid 0x21c24: 0 differing values on 14 frames after using the square-root table (rounded to nearest) and exact products before truncation. **Halftone** 0x25d80: truncate, then shift by 8. **Swirl 1** 0x2522c: 0 differing on 29 frames; shade shift is 7 there, 6 in the lava tunnel. **Photos** 0x202a4 etc.: see WRITEUP-asm.md 28; `holefx.js` (transpiled x86 that was still shipped in web/) and its memory image are gone. `tools/x2js.py`, which made it, is kept but unused.
**Mistake on the way**: a rounding helper that allocated typed arrays made the blob and metaball scenes 10 times slower (50 ms per frame); fixed, ms per frame now 1.1-5.9 and 14.3 for the tv (node, this machine).
**Browser**: `node tools/fftest.mjs` all checks passed, 23/23 seeks with canvas = node frame. Not checked: Chrome, sound by ear.
**Open**: 9289-9303 (last 3 frames of swirl 1) and 10304 jump to 16-17 / 255, cause not looked at; line shake [obj+0x20] after tick 5075 not modelled; balls scene keeps the old sprite code and order; all 3D scenes use the port's own rasteriser and transform. Next: the engine's transform, clipping, polygon order and span mappers (0x5a25d, 0x5a574, 0x5bd07), compared per stage with the oracle; the space or piikit scene first (error already about 1).

# Session 2026-12-25: the 3D engine, ten scenes exact
S=~/tmp/claude/bhyper-agent. Remote main at the start: 68a86df. Normal player 408 -> 1216 of 1858 frames exact, mean 4.588 -> 3.004; test mode against page 0 374 -> 1213, mean 3.726 -> 1.542.
**Modules** (`web/js/port/`): `fp.js` 24-bit chopped arithmetic; `scene3d.js` 3DS to world (meshes, tracks, cameras, lights); `geometry.js` transform, clip, light, buckets; `raster3d.js` mappers; `flares.js`; `particles.js`; `stage.js` ties them together; `scenes.js` the callbacks.
**Tests** (cwd re/rc, GEN=./js/hyper.trace.mjs, under capped.sh): `node enginetest.mjs $S/rc/s0 TICK...` feeds the port the original's memory and compares polygons, pixels and depth (HAZE=6368068,0.1,1 for the room; DBG=1 lists pixels per texture); `node scenetest.mjs $S/rc/s0 FILE CAMERA TICK...` compares camera, lights and meshes built from the file (RATE=1.2 for hallu and room, MATS=1). Ticks must be multiples of 7.
**Findings.** Unlit mappers: shading bit 2 clear (0x5b89c, 0x5bdf7). `lock` objects 0x4a93b. fistp overflow in the span ends (tick 5271, 36 px). Zoom factor 0x106a88 comes from counter +0x18 (records 0x1e210 between 0x1e248 and 0x1e254) and is computed at the flip for the next frame (tick 5082, 589 px).
hallu calls vt+0x30 (clear), space 0x20f68 and room 0x1f040 do not: uncovered pixels keep the picture of T-14 (two buffers alternate, 0x597c50/0x54cc48). Balls 0x24f08 copies raita.png first.
Haze table 0x2a714: 0 of 49152 entries differ; flares use 1-share (0x3142f). Balls camera: trunc(12.5*(song row at T-7 - 2495)), equal on the 17 frame numbers logged, then on all frames by pixels.
Eight grey sprite PNGs (love when mrsex gurdan mistral mike jate lebeau) were up to 2 levels off per channel; replaced by the original's 8-bit data (`grey.mjs`, `greyout.mjs` in $S). The flicker opacity must be rounded at each step (0x22d35).
**fftest**: opened pages the site does not have; it now tests only existing pages and requires HTTP 200 for pages and local links. 34 seeks, all equal to the node frames.
**Mistake on the way**: pictures drawn deep in the feedback chain were cached and reused for shallower requests, so a seek to 80 s differed from playing; the cache now stores the depth.
**Next**: type 0x45 materials (texture + environment + bump), used by the blob (dmoykk2, ticks 4074-5075), the morph objects (tick 9100: polygons equal, only pixels differ) and the metaballs (tick 7350: all 540 polygons are reported different; the lines shown differ in the light values only, the rest was not looked at). For the blob at ticks 4200 and 4900 polygon list and depth are already equal and only the mapper is missing. enginetest stops at tick 11200 (tv): a material without a texture reaches `triangle`.

# Session 2026-12-25 (3): playback pace
S=~/tmp/claude/bhyper-agent. `node tools/pace.mjs [URL]` measures the gaps between screen refreshes in headless Firefox in 21 spots.
**Cause of the slow spikes rooms**: the picture store dropped its *oldest entry*. After a seek the chain of 8 earlier pictures per tick pushed out the pictures the next ticks needed, so every frame painted 9 pictures (`cnt.mjs`: 9 paints, 65-80 ms per frame in node, for good). The particle emitter also replayed from its first call whenever the feedback asked for the call before.
**Changes, output identical**: store drops the picture farthest in time; skipped ticks are painted when skipped (`fillGap`); emitter states kept for the last 12 calls and every 16th; earlier pictures only colour the rows that can still be seen (`rowsSeen`, depth is still written everywhere for the flares); `chop` without typed arrays; the approximated engine has a separate loop for lit textures (`litTextureSpan`, tv scene); all ported scenes are built while loading.
**Check**: md5 of the picture before and after (`hashes.mjs`): normal mode 1860 frames at 7-tick steps + 11358 at 60 Hz + 500 random seeks, test mode 1860 + 150, 0 differing.
Node, median ms per frame at 60 Hz steps, before -> after: piikit2 69 -> 5, tv 24 -> 19, room 14 -> 12. First picture after a seek into piikit2 543 -> 59 ms.
**tv** still draws four pictures per frame (three nested earlier ones, at continuous times, so nothing can be kept).

# Session 2026-12-25 (4): blob, material type 0x45
Mapper: setup 0x43710 -> 0x5e77c (always perspective) -> inner loop 0x5ec1c. Texture and environment texel averaged (`&0xfefefe`, `>>1`), unlit, no bump (0x5e77c does not read a bump table; the flesh mapper 0x5f5b6 does). Port: `fillBlended` in raster3d.js, polygon type `BLENDED` in geometry.js.
`enginetest.mjs` at ticks 4200, 4900 (blob), 7350 (metaballs), 9100 (swirl object): 0 differing pixels and depths with the original's polygon list. The 540 metaball polygons "differ" only in vertex colours the mapper never reads.
Scene: 3DS frame = tick + 100, backdrop keltanai, FOV factor. Its object is removed (record 0x24c60, 72.298 s) one frame before the hallu room is installed: no drawing in that frame, the flip shows the buffer of two frames before (`emptyLast`).
Beat blur: a burst started one frame early where T/70 rounded down (69.9 s; `rec-t>=0.1` on floats), fixed; that also touched one metaball frame.
Result: blob 144/144 (was 1/144, 6.610); normal 1359/1858, mean 2.479; test mode 1354/1858, 1.285. Mesh building skips far-apart planes early: first blob picture 1281 -> 31 ms in node (built while loading).

# Session 2026-12-25 (5): first swirl, morph tracks
The object of morph.3ds has a morph track (chunk 0xB026): key = frame, object name. Per frame 0x39c10 picks the segment (same ease as the other tracks) and 0x46a38(own mesh, A, B, t) mixes positions (+4) and normals (+0x40), normalises with table 0x145140, then 0x32b30 per face for the planes. The own mesh is a copy (0x32824) whose coplanar flags are cleared, so faces 58/59 are not a run in the copy. Port: `mixMeshes`, `copyMesh` in scene3d.js.
`scenetest.mjs S morph Camera01 9100`: camera, positions, normals, planes, matrix all equal. Scene = grid of 0x2522c with the object drawn over it (`over`), 3DS frame = scene tick.
Result: 128.6-132.8 s all exact; swirl row 72 -> 115 of 152, normal 1402/1858, mean 2.447.
Last swirl (morph2.3ds, 139.8-143.7 s): geometry equal as well (`scenetest.mjs S morph2 Camera01 9905`), but its material is type 0x47, another mapper.

# Session 2026-12-25 (6): last swirl, material type 0x47
Setup 0x43910 -> mapper 0x5f24c, inner loop 0x5f5b6 = the two-texture mapper with a table of slopes read at the texel of the first texture; the two bytes are added to the environment coordinates and wrap at 256. Table checked in memory at tick 9905: `(h[x-1]-h[x+1])&255 | ((h[y-1]-h[y+1])&255)<<8` of `morbumpidx.png`, 65536 of 65536. Port: `slopes` in stage.js, `env.bump` in `fillBlended`.
The grid 0x25738 had two faults that showed in 7 of the 38 frames (1 to 12 pixels): start shade is 3145727.0 (0x4147ffff80000000), the port had 3145727.5; `tick*0.06` rounded up to 10.5 in the JS double at tick 175 where the x87 truncates the exact product (now `m()`).
Result: 139.8-143.7 s all exact, swirl 152/152, balls 140/140; normal 1440/1858, mean 2.432; test mode 1438/1858, 0.926.
Left: metaballs (100.7 s; the mapper is ready, tick 7350 already has 0 differing pixels with the original's polygon list, so the work is the sampler 0x24698 and mesher 0x3697c), tv (157.8 s, material without texture), flesh (172 s; same mapper as the last swirl).

# Session 2026-12-25 (7): metaballs and flesh
Dumped the iso objects of both scenes at ticks 7070, 7350, 8001, 12047, 12103, 12803 (field, vertices, faces, planes) and wrote `web/js/port/isosurface.js` from the listing (0x36550, 0x3697c, 0x377fc, samplers 0x24698 and 0x23ac0). First run: everything equal except two flesh ticks with 40 and 59 vertices too many: the cell loops of the mesher stop at n-1, the last layer of each axis is not walked. After that all six ticks have 0 differences in every stage.
Metaballs: the camera and the place of the node `meta` come from meta1.3ds at (row-0x740)*10 with the row playing when the picture is drawn; 142/142 on the first run.
Flesh: fixed camera, field of view 78 degrees as `chop(78*pi)*(1/180)`. Sparks: air drag 0.001 (0x1498f4, read in memory; 0.01 in the other emitters), one mass for all (4.1), up to 2000 alive. White end: the steady photo callback 0x22f64 has no copy shortcut, so white is 254. 137/138; the remaining frame at 172.0 s and the one at 171.9 s are drawn before the flesh callback's first call, so they belong to the tv scene. 185.8 s is exact too.
Result: normal 1717/1858, mean 1.068; test mode 1717/1858, 0.266. 400 random seeks over 7050-8029 and 12048-13005: 0 differing from the sequential run.
Left: tv (157.8 s) and the two frames after it.
