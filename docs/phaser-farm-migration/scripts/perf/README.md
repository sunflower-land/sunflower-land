# Phaser farm perf rig

Everything here measures a **production art-mode build** of this repo,
headless Chromium on the real GPU, one browser at a time. Nothing in engine
code was changed to build it.

Paths used below:

```sh
WT=$(git rev-parse --show-toplevel)   # the checkout you are measuring
R="$HOME/phaser-perf"                  # any folder outside the repo: build, node tools, run files
PERF=docs/phaser-farm-migration/scripts/perf
```

## One command: run a probe and diff it against the baseline

With the build served (see below), from `$WT`:

```sh
NODE_PATH="$R/node/node_modules" node $PERF/rig.js --profile phone --probe <name> --runs 3 \
  --out "$R/runs/probe-<name>-phone.json" --baseline "$R/runs/baseline-phone.json"
```

- `--profile phone|desktop`. Use the matching baseline file
  (`baseline-phone.json` / `baseline-desktop.json`).
- `--probe <name>` appends `&probe=<name>` to the real query string. The rig
  only passes it through; the app has to read it.
- It writes the JSON (raw per-run data + a `summary` of every numeric metric
  with values, median, min, max, spread %) and then prints the diff table:
  only metrics whose medians differ, with `outside` on the ones whose probe
  median falls outside the baseline's min-max. Anything not marked `outside`
  is within the baseline's own run-to-run noise.
- 3 runs of 20 s scenarios take about 13 minutes per profile.
- Diff two existing files: `node $PERF/rig.js compare <baseline.json> <probe.json>`.
- If the probe changes engine code, **rebuild first** (next section). A probe
  that is only a query-string switch needs no rebuild once the switch exists
  in the build.

## Rebuild

From `$WT` (node_modules and .env are symlinks to the main checkout):

```sh
VITE_API_URL= NODE_OPTIONS=--max-old-space-size=12288 \
  npx vite build --sourcemap --outDir "$R/dist" --emptyOutDir
```

- `VITE_API_URL=` (empty) makes it an art-mode build (no API).
- `--sourcemap` is a CLI flag, not a config edit; the rig needs the `.map`
  files to name allocation call sites. Nothing committed changes.
- `--outDir` puts the build outside the repo. About 2.5 minutes.
- The `.env` in use sets the testnet network, which is what turns the
  `PHASER_FARM` flag on; the rig also sets `localStorage.phaserFarm`.

## Serve

```sh
node $PERF/serve.js "$R/dist" 4173      # leave running; open http://localhost:4173/
```

Not `vite preview`: the fixture is an ~80 KB query string, browsers repeat it
in the Referer of every same-origin request, and Node's default 16 KB header
limit answers 431. `serve.js` raises the limit. Use **`localhost`**, not
`127.0.0.1`: the animation API's CORS allow-list has `http://localhost:4173`
and without it no Bumpkin / farm-hand sprite sheet loads (72 failed requests
and 4 missing characters on the first run on 127.0.0.1).

## Tooling outside the repo

```sh
mkdir -p "$R/node" && cd "$R/node" && npm init -y && npm i playwright-core@1.59 source-map@0.7.4
```

`package.json` / `yarn.lock` in the repo are untouched. The rig finds
Chromium at `CHROME_PATH`, else the newest `chromium-*` under
`~/Library/Caches/ms-playwright` (chromium-1243 here: the full "Chrome for
Testing" binary in new-headless mode, not the headless shell).
Launch flags: `--mute-audio --use-angle=metal --enable-gpu
--ignore-gpu-blocklist --enable-precise-memory-info`.

## Other modes

```sh
# does the fixture render? prints counts per renderer + console problems, saves a screenshot
NODE_PATH="$R/node/node_modules" node $PERF/rig.js --profile phone --verify --screenshot "$R/x.png"
# regenerate BASELINE-tables.md from run files
node $PERF/rig.js report "$R/BASELINE-tables.md" "$R/runs/baseline-phone.json" "$R/runs/baseline-desktop.json"
# the fixture on its own
node $PERF/fixture.js            # summary (counts)
node $PERF/fixture.js --query    # fixture=new&patch=<base64url>
node $PERF/catalog.js            # regenerate fixture-catalog.json from the game's tables
```

Flags: `--runs N`, `--out file.json`, `--duration <s>` (default 20),
`--url` (default `http://localhost:4173/`), `--skip-alloc`, `--skip-leak`,
`--cpu <rate>` (CDP CPU throttle, default none), `--unmuted` (drops
`--mute-audio`; the game stays muted through its own setting).

## What one run does

1. Boot `?fixture=new&patch=<fixture>[&probe=<name>]#/`, wait for
   `farm:cover-lift`, then until the GL texture count and the display list
   have been unchanged for 4 s, plus 3 s.
2. Static snapshot: canvas backing size, engine DPR, context attributes and
   samples, GL RENDERER, live GL objects, Phaser texture list, FX
   render-target pool, display list walk, per-renderer object counts, GPU and
   renderer process footprint.
3. **Pass A, timing** - `rest`, `pan`, `harvest`, 20 s each. rAF deltas, GL
   calls per frame, JS heap per frame, `Performance.getMetrics` deltas,
   per-process CPU time (`SystemInfo.getProcessInfo`), long tasks.
   No forced GC before or during pass A (it shrinks V8's young generation
   and multiplies scavenges by 12); `static.heapAfterGc` is taken after
   pass A's harvest.
4. A **fresh page** (new renderer process, clean heap), then **pass B,
   allocation** - the same three scenarios under
   `HeapProfiler.startSampling` (interval 8192 bytes, objects collected by
   minor and major GC included) and a `v8` trace for `MinorGC` / `MajorGC`
   events, counted only inside the measured window. Separate from pass A so
   the profilers do not sit in the timing.
5. Audio: every `AudioContext` constructed (with its construction stack,
   source-mapped), decoded bytes, Howler and Phaser sound-manager state,
   while muted and while hidden.
6. Leak check: six farm -> interior -> farm hops (`#/home`, `#/barn`,
   `#/hen-house`, twice), forced GC, snapshots before / after lap 3 / after
   lap 6.

Scenarios:

- `rest`: no input, camera still.
- `pan`: drag strokes of 45% of the short viewport side, 30 moves ~16 ms
  apart, lift, 120 ms pause, cycling left / up / right / down so a cycle ends
  where it began. Phone: CDP `Input.dispatchTouchEvent`. Desktop:
  `page.mouse`. `strokesThatMovedCamera` (must equal `strokes`) and
  `cameraTravelWorldPx` in the output prove the camera moved on every
  stroke. It is a gentle pan: about 68 world px per stroke on phone.
- `harvest`: **real input on the canvas** (not `bridge.dispatch`): the rig
  reads the screen position of every ready plot from the live camera, keeps
  the ones where `document.elementFromPoint` is the game canvas, and taps
  them (`touchscreen.tap` / `mouse.click`) spread over the window.
  `harvested` in the output is the state diff, so a tap that missed shows.

## The fixture (docs/.../perf/fixture.js)

A maxed 42-expansion **swamp** island with Basic Biome, generated by code,
passed as `?fixture=new&patch=<base64url JSON>` in the real query string
(60,206 bytes of JSON, 80,293 bytes of query).

- How art mode picks the farm: `getPreviewFarm` (lib/preview/previewState.ts)
  starts from `OFFLINE_FARM`, or the named `fixture`, then deep-merges
  `patch`. Expansion count is `inventory["Basic Land"]`; island art is
  `island.type` + biome + season. Swamp is the first island whose cap is 42
  (`ISLAND_MAX_EXPANSION`).
- Why `fixture=new` and not `fixture=swamp`: the island fixtures mint random
  node ids on every page load, and the patch format cannot replace an object
  wholesale (objects merge; only `null` deletes). `INITIAL_FARM` has fixed
  ids (trees 1-3, stones 1-2, three buildings), so the patch deletes those
  and owns every object. Also note the default `OFFLINE_FARM` in this build
  is the iSPANK capture, not an empty farm.
- The patch was not too large for a URL in Chrome; it was too large for a
  stock static server's headers. Solved in `serve.js`, not by moving the
  state elsewhere.
- Times are `$now±…` tokens, so growth stages and bars are the same on any
  day.

Contents (from `node fixture.js`) and what was verified on screen (from
`--verify`, the per-renderer object maps; identical on both profiles):

| Slice                        | In the patch                                       | Rendered (renderer map)                                                                          |
| ---------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| expansions / island          | 42 / swamp                                         | land base `level_42` texture loaded                                                              |
| crop plots                   | 91 (70 ready, 14 growing at 7 stages, 7 empty)     | crops.plots 91                                                                                   |
| trees                        | 14 (half recovering)                               | trees.nodes 14                                                                                   |
| stones / iron / gold         | 12 / 8 / 6                                         | 12 / 8 / 6                                                                                       |
| crimstones / sunstones       | 4 / 2                                              | 4 / 2                                                                                            |
| ascension crystals           | 2                                                  | 2                                                                                                |
| oil reserves / lava pits     | 4 / 3                                              | 4 / 3 (2 lava bars)                                                                              |
| fruit patches                | 12 (5 ripe, 5 regrowing, 2 empty)                  | 12                                                                                               |
| flower beds / beehives       | 6 / 6                                              | 6 / 6 (4 bees out)                                                                               |
| boulder / mushrooms          | 1 / 3                                              | 1 / 3                                                                                            |
| salt nodes / water traps     | 6 / 4 spots (2 traps)                              | 6 / 4                                                                                            |
| buildings                    | 25 (one of each; Mansion as the home)              | buildings.nodes 25                                                                               |
| collectibles                 | 389 placed, 337 names                              | collectibles.nodes 373 + 4 pets + 12 Dirt Path painted by DirtLayer                              |
| - animated                   | 126                                                | sprites with a running animation: 153 on both profiles (collectibles plus mushrooms, bees, NPCs) |
| - static table / template    | 173 / 28                                           |                                                                                                  |
| - preFX                      | 10 (2 rubbed Genie Lamps, 8 spent weather shields) | displayList.withPreFX 10                                                                         |
| - autotiled                  | 52 (fences, tiles, dirt path)                      |                                                                                                  |
| farm hands / bumpkin         | 3 + player                                         | players.entries 4                                                                                |
| buds / common pets / airdrop | 3 / 4 / 1                                          | 3 / 4 / 1                                                                                        |
| hen house / barn animals     | 20 / 20                                            | seen in the leak-check hops                                                                      |

Display list on the farm: 1,486 objects (604 Image, 595 Zone, 160 Sprite, 62
Rectangle, 32 Container, 31 Text, 2 RenderTexture). Screenshots:
`$R/fixture-phone.png`, `$R/fixture-desktop.png`,
`$R/baseline-phone.png`, `$R/baseline-desktop.png`.

Console noise that is NOT a renderer bailing (present on every load of an
art-mode build): Colyseus `localhost:2567` refused, `pageerror: AU-002`,
`Failed to construct 'URL'`, analytics / web3modal 4xx, MoonForge warnings,
`/pwa/manifest.webmanifest` 404. The one real renderer failure I hit
(`PetRenderer sync failed: Invalid time value`, a pet with no
`requests.fedAt`) was a fixture bug and is fixed in the fixture.

Not in the fixture: NFT pets (their sheets come from a per-id CDN path),
landscaping mode, visiting mode, weather events, the crop machine queue,
anything on interiors beyond 20 + 20 animals and two home collectibles.

## Files created or edited

In the repo (all new, all under `docs/phaser-farm-migration/scripts/perf/`;
no existing file was edited, no engine or app file was touched, no hook line
was needed):

- `rig.js` - the driver, plus `compare` and `report`.
- `rig-page.js` - the init script: WebGL / audio / listener wrappers, frame
  recorder, Phaser snapshot.
- `fixture.js` - the fixture generator.
- `fixture-catalog.json` - collectible / building / resource sizes and draw
  kind, generated by:
- `catalog.js` - bundles the game's own tables with vite's esbuild.
- `serve.js` - static server with a large header limit.

`boot.js`, `action.js`, `interact.js`, `hops.js`, `compare.js` are unchanged.
Nothing was committed.

Outside the repo, under `$R`: `dist/` (the build), `node/` (playwright-core,
source-map), `runs/*.json`, `BASELINE.md`, `BASELINE-tables.md`, `RIG.md`,
screenshots, `run-baseline.sh`, logs.

## Known limitations

See the "what it cannot see" section of BASELINE.md. The short list: the GPU
is this Mac's (an Apple M5), not a phone's; headless Chrome is vsync-capped
at 60 Hz here, so frame time saturates at 16.67 ms and the sensitive numbers
are main-thread ms per frame and process CPU; GL byte counts are what the
page asked for, not what the driver committed; the hidden-tab test is
synthetic; the DOM listener tracker over-counts listeners on discarded nodes.

## Reading a probe result

- Trust the count metrics first. Draw calls, binds, vertices, GL objects and
  bytes, texture uploads, display-list counts and allocation MB/s repeat to
  within about 1% (most to the digit). A probe that moves one is real.
- Main-thread busy %, ms per frame and process CPU % swung by up to 36%
  between identical runs and by more between sessions (machine load, core
  scheduling). For a timing claim, run baseline and probe back to back
  (`--runs 3` each, ideally alternating), and do not believe a difference
  under about 35%. Re-record the baseline rather than reuse this one if the
  machine state has changed.
- Frame times are vsync-saturated at 16.67 ms. Add `--cpu 4` to see frames
  drop; with it, read frame times only, not busy %.
- Pass A (heap sawtooth) and pass B (sampling profiler) allocation rates
  agree to about 2%. Pass B's GC milliseconds are about 2x an unprofiled
  page's; GC counts are real and repeat to +-1.
- Frames are vsync-capped: 1,200 per 20 s. A cheaper frame shows as lower
  busy %, never higher fps. Check `frames.frames` is equal before comparing
  busy %.

## Verification pass (2026-12-03, second agent)

Three rig bugs were found and fixed, and both baselines re-recorded (the old
files are in `$R/runs/superseded-before-verify/`):

- `rig-page.js`: the hot GL wrappers used `arguments` and allocated about
  4 MB/s, charged by the profiler to Phaser's `flush`. Now fixed-arity
  (`hot1`..`hot4`), no allocation. Control: bare page 16.1 MB/s, rig 16.3-16.6.
- `rig.js`: the forced GC that preceded pass A is now after it (see step 3).
- `rig.js`: pass B runs on a fresh page instead of a reload; GC events are
  filtered to the window; pan records per-stroke camera movement.

`$R/verify-check.js <perf dir> rig|bare` is the control experiment (rest,
20 s windows, with/without the wrappers, before/after a forced GC).
`runs/supplement-phone-cpu4.json`, `runs/audio-unmuted-phone.json` and
`compare-example-cpu4.md` predate the fixes: their allocation and GC numbers
are not comparable with the current baseline (frame times and audio states
are).

Not in the fixture / not measured (name these in any audit claim): greenhouse,
cave, pet house and interior-floor scenes; clutter; the upcoming-expansion
marker; NFT pets; weather; landscaping; visiting. Timed scenarios run on the
main farm only.

## State left behind

- No browser and no server are running. Start `serve.js` again before a run.
- `$R/runs/invalid-no-reload/` holds a first baseline whose pass B did not
  reload the page; it is not used. `$R/headline.js` and `$R/gc-check.js` are
  the one-off scripts behind BASELINE.md's side-by-side tables and its
  instrument-effect table.
- An idle dev server belonging to the desktop session was listening on :3000
  throughout; I left it alone.
