# HYPERVENTILATION (Byterapers, Remedy '98) - JavaScript port + reverse engineering

## Run
```
cd web && python3 -m http.server 8000      # open http://localhost:8000/  (click / Space to start; sound needs a user gesture)
```
Player: canvas 320x240 shown at **4:3** (the original's VESA 320x240 mode has square pixels; the picture is a 320x200 viewport with 20-pixel bars, like the original),
music through libopenmpt (chiptune3, `web/vendor`), play/pause, a seek bar that works anywhere (the whole demo is a pure function of the music time, so seeking just sets the
module position with `setPos` and re-renders), fullscreen, keys: Space, Left/Right (5 s, Shift 10 s), Up/Down (previous/next scene), Home/End, F, M, C.
Display option **CRT** (checkbox / key `C`, remembered, off by default): a CSS scanline overlay (one soft dark band per canvas row, faint vignette). The stage height is snapped to a whole number k of device pixels per source row so the bands are regular (no moire); unavailable when k<2 (small window). Display only, pixel data untouched.
Tests: `node tools/shot.mjs OUTDIR t1 t2 ...` (frames of the port in headless Chrome), `node tools/perf.mjs` (3-11 ms/frame), `node tools/uitest.mjs` (play/pause/seek smoke test); these three need Chrome. `node tools/fftest.mjs` (headless Firefox: pages, play, pause, 34 seeks with the canvas equal to the frame computed in node; Play, cancel and seek while the music is still loading, and a missing music file), `node tools/portcmp.mjs SHOWN.bin [normal|test] [T0 T1]` (the player in node against every displayed frame; `re/NOTES.md` says how to make SHOWN.bin). Audio is not listened to by any test.

## What is here
* `HYPER.exe Hyper.dat Hypermmx.xm hyper.nfo File_id.diz` - originals (untouched).
* `re/` reverse-engineering: `unpack_pmodew.py`/`unpack_clean.py` (run PMODE/W's own loader under Unicorn; `mem_clean.bin` = image at the program entry 0x2bbf8, **clean** - the first dump was taken while the demo
  ran and was dirty), `emucore.py` (DOS/DPMI/VBE/MIDAS-timer/VGA stubs), `boot.py` (boots the original to its main loop, `state.bin`), `harness.py`/`golden.py` (virtual 70 Hz clock; renders real frames
  of the original; `CKPT=dir` writes checkpoints; frames of the original in `re/golden/`), `lightdump.py` (logs the original's per-frame light lists, input of `tools/bake_lights.py`), `boot_trace.py` (which scene loads which files), `prof.py` (hot blocks), `ds.py`/`xref.py`/`callers.py` (disassembly helpers),
  `xm_times.json`, `data.lst`, `catalogue.md`, `dat/` (the 104 files extracted from Hyper.dat).
* `re/rc/` static recompile of the original used as an offline oracle (never shipped); `web/js/port/` the parts ported from the listing: `clock.js`, `layer2d.js`, `photos.js`, `grids.js`, `scene3d.js`, `geometry.js`, `raster3d.js`, `isosurface.js`, `particles.js`, `flares.js`, `scenes.js`.
* `tools/` `portcmp.mjs`, `portnode.mjs`, `fftest.mjs`, `bake_lights.py` (light-range animation sampled for the old engine, no longer used by the player), `script_dump.py` (decodes the in-binary script and sprite tables), `xmtime.py` (XM order/row -> seconds), `parse3ds.py`, `kfinfo.py`, `catalogue.py`, `sheet.py`, `cmp.py`, `shot.mjs`, `perf.mjs`, `uitest.mjs`.
* `web/` the player; `web/about.html` (the original) and `web/porting.html` (how it was ported, what is exact); `web/viewer3d.html` an interactive 3D viewer of the scenes; `figures/` the figures of the write-ups (`tools/make_figures.py`, `tools/export_meshes.mjs`). `WRITEUP-asm.md` (56 sections of verified asm), `WRITEUP-effects.md` (timeline, engine, catalogue of objects/scenes), `shots/` contact sheets.

Hyper.dat = "(B)ZIP": 16-byte header (magic, 0x102, count = 104) then 0x30-byte entries `{name[0x20], offset, size, size, 0}`; files stored raw (PNG, 3DS, `data.lst`). `lens.png` is a BMP (converted to PNG in `web/assets`); `PALLO.PNG` is a 3DS.

## Faithful vs approximated (be honest)
Faithful (recovered from the binary): the **timeline** (all 168 script records, 43 sprite definitions, flash/fade commands, converted to seconds with the XM tempo model), the **assets** and which scene uses which,
the **3DS data** (meshes, UVs, materials, cameras, lights, keyframe tracks, 1 tick = 1 frame, coordinate swap, FOV/aspect convention measured against the original's camera object), the 320x240 mode / 4:3 display,
the music (the real XM through libopenmpt).
Lighting is now the original's model (reverse engineered from 0x463ec: per-vertex RGB point lights with inner/outer smooth-step range, ambient from the 3DS file, depth fade, 63-level shade LUT, the animated range of the 'flash' lights sampled from the original; see `WRITEUP-effects.md`, `WRITEUP-asm.md` section 10).
**What "exact" is measured against.** The reference is every frame the original displays in one emulated run: 1858 frames, one per 7 ticks of the 70 Hz timer, on a virtual clock. A static recompile of HYPER.EXE (`re/rc/`, offline only) reproduces the emulator's picture on all 1858 frame boundaries (page 0, 0 differing bytes) and then gives the page that is really shown, because the original flips between three pages. The older reference frames (`re/golden`) read page 0 only, so they are up to two frames old; the earlier figures of this README (5.85 on 37 tuned frames) were measured on those and understated the player's error: against the displayed frames it was 9.07.

**The normal player today: 1858 of 1858 displayed frames with 0 differing pixels, mean error 0.00 / 255** (`node tools/portcmp.mjs SHOWN.bin`; test mode `?test=1` against the page-0 frames: 1858 of 1858, mean 0.00).

| Scene | From (s) | Exact frames | Mean error /255 | Before (2026-12-24) | Worst frame |
|---|---|---|---|---|---|
| space | 0.1 | 300 / 300 | 0.000 | 2.733 | - |
| lava tunnel | 30.1 | 142 / 142 | 0.000 | 9.309 | - |
| room | 44.3 | 68 / 68 | 0.000 | 12.917 | - |
| portrait | 51.1 | 71 / 71 | 0.000 | 1.419 | - |
| blob | 58.2 | 144 / 144 | 0.000 | 8.817 | - |
| hallu | 72.6 | 105 / 105 | 0.000 | 2.729 | - |
| piikit | 83.1 | 35 / 35 | 0.000 | 1.304 | - |
| hallu2 | 86.6 | 71 / 71 | 0.000 | 3.016 | - |
| piikit2 | 93.7 | 70 / 70 | 0.000 | 3.132 | - |
| metaballs | 100.7 | 142 / 142 | 0.000 | 12.333 | - |
| photos | 114.9 | 137 / 137 | 0.000 | 8.042 | - |
| swirl | 128.6 | 152 / 152 | 0.000 | 18.482 | - |
| balls | 143.8 | 140 / 140 | 0.000 | 16.368 | - |
| tv | 157.8 | 142 / 142 | 0.000 | 15.002 | - |
| flesh | 172.0 | 138 / 138 | 0.000 | 11.359 | - |
| end | 185.8 | 1 / 1 | 0.000 | 43.307 | - |

* Exact, every frame of the scene: space (0-30 s), lava tunnel, room, portrait, blob, both hallu scenes and both spikes rooms (piikit), the photos, all parts of the swirl scene with their morphing objects, both runs of the halftone and the balls, the metaballs, the television sets and the flesh scene up to the end, with their sprites, fades, flash, beat blur, row shake, particles and lens flares.
* These 3D scenes run on `web/js/port/scene3d.js` (3DS file to world), `geometry.js` (transform, clipping, lighting, polygon order), `raster3d.js` (span mappers) and `flares.js`/`particles.js`, written after the listing with the original's rounding. `re/rc/enginetest.mjs` and `re/rc/scenetest.mjs` compare the stages with the recompile's memory.
* The metaballs and the flesh are surfaces built anew for every picture (`isosurface.js`). At six ticks (7070, 7350, 8001, 12047, 12103, 12803) the density values, vertices, normals, texture coordinates, faces and planes equal the recompile's memory, 0 different.
* On the television screens the picture of the frame before is drawn with the original's own mapper. The old approximate engine is gone from the player (2026-12-25).
* Photo grids: camera equal on 137 of 137 calls; 164 of 730,210 grid values differ slightly (JavaScript doubles against the x87's 64-bit mantissa); no pixel differs because of it.
* Random values: the original has one random generator, seeded from the clock. The port takes one number from the reference run, the generator's state at its start (2968709894), and computes the rest from the script: shake and flicker of the lyrics, blur radii, row shake, all particles, and where the balls of the flesh scene start and come back (`web/js/port/random.js`). `re/rc/randtest.mjs`: the state is equal at the start of all 1858 frames. Another start of the original would show other values.
* Script records take effect on the reference run's 7-tick grid, up to 86 ms later than on a machine that draws every tick. The photo background advances once per 7 ticks (10 steps a second), as before.
* Values read from the original's memory or setup code, not from the data files: the haze of the room (colour 0x612b44, share 0.1 to 1), the multiplier and flare flag of the hallu spark lights.
* Pace in headless Firefox (`node tools/pace.mjs`, 21 spots, 3 s each, this machine): 59 to 61 refreshes a second in every scene, no gap over 40 ms after the first 0.7 seconds. In those first 0.7 seconds after a seek there is one gap in the second spikes room, one late in the flesh scene and one or two in the tv scene (46 to 91 ms), mostly the picture of the seek itself; with the player before, there were 7 in each of the first and the last.
* The television sets show earlier pictures too, but only those that can be seen are painted: the polygons are drawn first, and the picture before is asked for only the pixels that show on a visible screen. After a seek that takes 2 to 11 pictures (197 seeks measured in node: median 38 ms, at most 72 ms).
* The spikes rooms add the picture shown 7 ticks earlier to the new one, so every frame depends on a chain of earlier ones. The player keeps the last pictures and also paints the ticks the display skipped, because they are needed 7 ticks later (`Demo.play`). After a seek there is nothing to keep, and each of the seven ticks between two frames has its own chain of up to eight pictures (up to 11 in the tv scene). They are painted a few per refresh; until its chain is done a tick is left out. So the page does not stall, but the first 0.7 seconds still show only 21 to 37 new pictures instead of 42, about as many as before, with waits up to 91 ms. Every picture shown is complete: `node tools/playtest.mjs`, 1826 pictures after 16 seeks, 0 differing from the one painted for that tick alone.

**Two more runs (2026-12-25).** The port was written against one run: 7 ticks per frame and one state of the random generator. To see whether it is exact beyond that, two others were made with another step and another generator state (`re/rc/frames.mjs SNAP OUT STEP SEED`, `STEP=n SEED=n node tools/portcmp.mjs OUT`):

| run | frames | exact |
|---|---|---|
| 7 ticks per frame (10 frames/s), generator 2968709894 | 1858 | 1858 |
| 5 ticks per frame (14 frames/s), generator 123456789 | 2602 | 2601 |
| 1 tick per frame (70 frames/s, a PC that keeps up with the timer), generator 987654321 | 13006 | 13001 |

The recompile equals Unicorn on page 0 at all 2602 frame boundaries of the 5-tick run; the 1-tick run was not made in Unicorn. The first comparison with the 5-tick run gave only 1746 of 2602. The causes were errors of the port that the 7-tick run could not show: 7 ticks and 0.1 s written as constants in the particles, the photo camera and the drift of a lyric; the blob disappearing one frame early or late; and the white flash being kept in the picture buffer, where a gap between polygons showed it again two frames later.
The frames that still differ: four (one, and three) have one wrong pixel in the tv scene, or a copy of it on a screen, because the mapper there reads just past the end of the picture, in memory the port does not have; one has one pixel in the photos (JavaScript doubles against the x87's 64-bit mantissa); one, at tick 8040, has 6 pixels with red one step off, cause not found.

**What depends on the step.** These things advance once per frame and not with time: the balls in the flesh scene, the feedback trail and the screens in screens, blur radius, row shake and lyric shake, the photo camera's turning, and the number of random values drawn. The original therefore looks different at every frame rate and there is no one right picture for a moment. The player keeps the 7-tick run (the one it was checked against first) and draws the ticks between its frames with the same rules, a frame before being 7 ticks before. At every 7th tick it shows that run exactly; the pictures between them are no run of the original. Showing the 70 frames/s run instead would be a change of one constant (`EVENT_GRID` in `clock.js`), with shorter trails and flesh balls 7 times as fast; which rate the authors saw is not known.

**Not covered:** other steps and generator states than these three, steps that change during a run (as on a real PC), and anything after 185.8 s.
Known gaps: no text-mode menu, timing of lyric strip animation. Sound is not emulated in the harness (No-Sound device forced; the 70 Hz timer and MIDAS position are injected), so original frames are ground truth for visuals only.

**Firefox: picture slightly early.** Reading the browser's `AudioContext.outputLatency` can freeze the page for good in Firefox (cause unknown), so since 2026-12-24 the player does not read it there and the picture runs ahead of the sound by the output delay, which is not measured. Headless Firefox, load + Play + seek: 1 of 12 loads froze with the read, 0 of 30 without it.

## Pitfalls found while emulating (useful if you redo it)
Watcom's `sbrk` uses `lsl` on DS as the initial break and refuses a break below the initial ESP; the DOS-memory pool for DPMI 0x100 must not overlap the image at 0x1b000-0x70000 (it silently overwrote
code at 0x20010 and crashed the run at 115 s); `__InitRtns` flags are already set in a dump taken after start-up (static constructors, e.g. `cout`, would be skipped).

## Write-ups on the site

The write-ups are published as HTML next to the player (`web/writeups/`, generated from `WRITEUP-*.md` and the referenced `figures/`; needs pandoc). After editing a write-up, regenerate with:

```
../tools/mkwriteups.sh . web    # shared script: demoports/tools/mkwriteups.sh REPO_DIR PUBLISH_SUBDIR
```
