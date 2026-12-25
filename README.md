# HYPERVENTILATION (Byterapers, Remedy '98) - JavaScript port + reverse engineering

## Run
```
cd web && python3 -m http.server 8000      # open http://localhost:8000/  (click / Space to start; sound needs a user gesture)
```
Player: canvas 320x240 shown at **4:3** (the original's VESA 320x240 mode has square pixels; the picture is a 320x200 viewport with 20-pixel bars, like the original),
music through libopenmpt (chiptune3, `web/vendor`), play/pause, a seek bar that works anywhere (the whole demo is a pure function of the music time, so seeking just sets the
module position with `setPos` and re-renders), fullscreen, keys: Space, Left/Right (5 s, Shift 10 s), Up/Down (previous/next scene), Home/End, F, M, C.
Display option **CRT** (checkbox / key `C`, remembered, off by default): a CSS scanline overlay (one soft dark band per canvas row, faint vignette). The stage height is snapped to a whole number k of device pixels per source row so the bands are regular (no moire); unavailable when k<2 (small window). Display only, pixel data untouched.
Tests: `node tools/shot.mjs OUTDIR t1 t2 ...` (frames of the port in headless Chrome), `node tools/perf.mjs` (3-11 ms/frame), `node tools/uitest.mjs` (play/pause/seek smoke test); these three need Chrome. `node tools/fftest.mjs` (headless Firefox: pages, play, pause, 23 seeks with the canvas equal to the frame computed in node), `node tools/portcmp.mjs SHOWN.bin [normal|test] [T0 T1]` (the player in node against every displayed frame; `re/NOTES.md` says how to make SHOWN.bin). Audio is not listened to by any test.

## What is here
* `HYPER.exe Hyper.dat Hypermmx.xm hyper.nfo File_id.diz` - originals (untouched).
* `re/` reverse-engineering: `unpack_pmodew.py`/`unpack_clean.py` (run PMODE/W's own loader under Unicorn; `mem_clean.bin` = image at the program entry 0x2bbf8, **clean** - the first dump was taken while the demo
  ran and was dirty), `emucore.py` (DOS/DPMI/VBE/MIDAS-timer/VGA stubs), `boot.py` (boots the original to its main loop, `state.bin`), `harness.py`/`golden.py` (virtual 70 Hz clock; renders real frames
  of the original; `CKPT=dir` writes checkpoints; frames of the original in `re/golden/`), `lightdump.py` (logs the original's per-frame light lists, input of `tools/bake_lights.py`), `boot_trace.py` (which scene loads which files), `prof.py` (hot blocks), `ds.py`/`xref.py`/`callers.py` (disassembly helpers),
  `xm_times.json`, `data.lst`, `catalogue.md`, `dat/` (the 104 files extracted from Hyper.dat).
* `re/rc/` static recompile of the original used as an offline oracle (never shipped); `web/js/port/` the parts ported from the listing: `clock.js`, `layer2d.js`, `photos.js`, `scenes.js`.
* `tools/` `portcmp.mjs`, `portnode.mjs`, `fftest.mjs`, `bake_lights.py` (light-range animation -> `web/assets/lightanim.json`), `script_dump.py` (decodes the in-binary script and sprite tables), `xmtime.py` (XM order/row -> seconds), `parse3ds.py`, `kfinfo.py`, `catalogue.py`, `sheet.py`, `cmp.py`, `shot.mjs`, `perf.mjs`, `uitest.mjs`.
* `web/` the player; `web/viewer3d.html` an interactive 3D viewer of the scenes; `figures/` the figures of the write-ups (`tools/make_figures.py`, `tools/export_meshes.mjs`). `WRITEUP-asm.md` (56 sections of verified asm), `WRITEUP-effects.md` (timeline, engine, catalogue of objects/scenes), `shots/` contact sheets.

Hyper.dat = "(B)ZIP": 16-byte header (magic, 0x102, count = 104) then 0x30-byte entries `{name[0x20], offset, size, size, 0}`; files stored raw (PNG, 3DS, `data.lst`). `lens.png` is a BMP (converted to PNG in `web/assets`); `PALLO.PNG` is a 3DS.

## Faithful vs approximated (be honest)
Faithful (recovered from the binary): the **timeline** (all 168 script records, 43 sprite definitions, flash/fade commands, converted to seconds with the XM tempo model), the **assets** and which scene uses which,
the **3DS data** (meshes, UVs, materials, cameras, lights, keyframe tracks, 1 tick = 1 frame, coordinate swap, FOV/aspect convention measured against the original's camera object), the 320x240 mode / 4:3 display,
the music (the real XM through libopenmpt).
Lighting is now the original's model (reverse engineered from 0x463ec: per-vertex RGB point lights with inner/outer smooth-step range, ambient from the 3DS file, depth fade, 63-level shade LUT, the animated range of the 'flash' lights sampled from the original; see `WRITEUP-effects.md`, `WRITEUP-asm.md` section 10).
**What "exact" is measured against.** The reference is every frame the original displays in one emulated run: 1858 frames, one per 7 ticks of the 70 Hz timer, on a virtual clock. A static recompile of HYPER.EXE (`re/rc/`, offline only) reproduces the emulator's picture on all 1858 frame boundaries (page 0, 0 differing bytes) and then gives the page that is really shown, because the original flips between three pages. The older reference frames (`re/golden`) read page 0 only, so they are up to two frames old; the earlier figures of this README (5.85 on 37 tuned frames) were measured on those and understated the player's error: against the displayed frames it was 9.07.

**The normal player today: 1216 of 1858 displayed frames with 0 differing pixels, mean error 3.00 / 255** (`node tools/portcmp.mjs SHOWN.bin`; test mode `?test=1` against the page-0 frames: 1213 of 1858, mean 1.54).

| Scene | From (s) | Exact frames | Mean error /255 | Before (2026-12-24) | Worst frame |
|---|---|---|---|---|---|
| space | 0.1 | 300 / 300 | 0.000 | 2.733 | - |
| lava tunnel | 30.1 | 142 / 142 | 0.000 | 9.309 | - |
| room | 44.3 | 68 / 68 | 0.000 | 12.917 | - |
| portrait | 51.1 | 71 / 71 | 0.000 | 1.419 | - |
| blob | 58.2 | 1 / 144 | 6.610 | 8.817 | 20.49 at 58.9 s |
| hallu | 72.6 | 105 / 105 | 0.000 | 2.729 | - |
| piikit | 83.1 | 35 / 35 | 0.000 | 1.304 | - |
| hallu2 | 86.6 | 71 / 71 | 0.000 | 3.016 | - |
| piikit2 | 93.7 | 70 / 70 | 0.000 | 3.132 | - |
| metaballs | 100.7 | 3 / 142 | 9.206 | 12.333 | 35.41 at 114.4 s |
| photos | 114.9 | 137 / 137 | 0.000 | 8.042 | - |
| swirl | 128.6 | 72 / 152 | 0.569 | 18.482 | 16.88 at 132.9 s |
| balls | 143.8 | 139 / 140 | 0.007 | 16.368 | 1.03 at 143.8 s |
| tv | 157.8 | 2 / 141 | 13.877 | 15.014 | 22.93 at 170.6 s |
| (gap) | 171.9 | 0 / 1 | 14.722 | 13.337 | 14.72 at 171.9 s |
| flesh | 172.0 | 0 / 138 | 9.155 | 11.359 | 15.24 at 174.8 s |
| end | 185.8 | 0 / 1 | 0.807 | 43.307 | 0.81 at 185.8 s |

* Exact, every frame of the scene: space (0-30 s), lava tunnel, room, portrait, both hallu scenes and both spikes rooms (piikit), the photos, the two-layer swirl (133.0-136.9 s), both runs of the halftone and the balls, with their sprites, fades, flash, beat blur, row shake, particles and lens flares. The balls row shows 139 of 140 because its first frame still belongs to the last swirl.
* These 3D scenes run on `web/js/port/scene3d.js` (3DS file to world), `geometry.js` (transform, clipping, lighting, polygon order), `raster3d.js` (span mappers) and `flares.js`/`particles.js`, written after the listing with the original's rounding. `re/rc/enginetest.mjs` and `re/rc/scenetest.mjs` compare the stages with the recompile's memory.
* The other 3D scenes (blob, metaballs, the objects of the first and last swirl, tv, flesh) still use the older approximate engine (`web/js/engine.js`).
* First swirl (128.6-132.8 s): the background grid is exact (equal to the original's memory on the 29 frames compared); the morph object on it is not.
* Photo grids: camera equal on 137 of 137 calls; 164 of 730,210 grid values differ slightly (JavaScript doubles against the x87's 64-bit mantissa); no pixel differs because of it.
* Values taken from the reference run, not computed: the sprites' random shake and flicker (`jitter.json`), the blur radii (`blur.json`), the state of the random generator at each particle and row-shake call (`pseeds.json`), and in the scenes not yet exact the light, flare and particle data. The original seeds its random generator from the clock.
* Script records take effect on the reference run's 7-tick grid, up to 86 ms later than on a machine that draws every tick. The photo background advances once per 7 ticks (10 steps a second), as before.
* Values read from the original's memory or setup code, not from the data files: the haze of the room (colour 0x612b44, share 0.1 to 1), the multiplier and flare flag of the hallu spark lights.
* Pace in headless Firefox (`node tools/pace.mjs`, 21 spots, 3 s each, this machine, with other jobs running): 55 to 61 refreshes a second everywhere except the tv scene, which reaches 37 to 39 (median gap 26 ms, 95% under 36 ms, 0 to 4 of about 112 gaps over 40 ms). Before 2026-12-25 the first spikes room ran at 29 refreshes a second with gaps up to 99 ms and the second at 20 with a median gap of 60 ms.
* The spikes rooms add the picture shown 7 ticks earlier to the new one, so every frame depends on a chain of earlier ones. The player draws the frame of the current tick on each screen refresh, keeps the last pictures, and also paints the ticks the display skipped, because they are needed 7 ticks later. After a seek there is nothing to keep: the first seven pictures each paint their chain of eight, about 0.05 to 0.07 s each, so the first half second after a seek into these rooms is not smooth.

**Approximated:** the 3D picture of the scenes not listed as exact. Environment/bump mapping is my own formulation; particles/flares are additive sprites; metaballs are the original's real 3D iso-surface (5 Wyvill balls, 17^3 grid, marching cubes with the original's table) but shaded with my own texture+env blend, without the translucent depth-sorted passes and blur; tv and flesh scenes use guessed cameras/time offsets (flesh shape is not what the original shows); morph objects are interpolated linearly between targets (3DS track 0xB026); the yellow ball around 60-72 s uses dmoykk2. Scene windows after 100 s come from the script + frames, not the render-callback trace. TCB tangents are not normalised exactly like lib3ds; back-face culling is a guess for several files. The tv (t1 171.9) and flesh (t0 172.0) scenes leave a 0.1 s gap, not checked against the original.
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
