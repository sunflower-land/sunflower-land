# Plaza client measurements: before and after

The handover summary (what changed, decisions, what remains, PR split) is in
[RESULTS.md](RESULTS.md). This file holds the full before/after tables.

Recorded 2026-12-14. This re-runs the client rig matrix from
[BASELINE.md](BASELINE.md) on the changed code (SPEC items 4-17 and 19-21:
crisp rendering, event-driven roster, interpolation, culling, no remote physics,
frame pacer, outfit queue/cap, crowd detail, scene-level picking, leak fixes,
narrower React selectors). The configs, flags and machine are the same as the
baseline. Item 18 (shared atlas pages) is not in this build.

## How it was measured

- **Builds:** "before" is the baseline's production art-mode build
  (`dist-world`, unmodified world code plus the synthetic crowd). "After" is a
  fresh production art-mode build of the current worktree (`dist-world-after`,
  `VITE_API_URL= vite build --sourcemap`), served on `localhost:4178` by the
  farm rig's `serve.js`.
- **Browser, crowd, scenarios, runs:** identical to BASELINE.md. Headless
  Chrome for Testing on ANGLE Metal, Apple M5, macOS, vsync 60 Hz. Crowd
  `--moving 0.5 --unique 0.2 --aura 0.1 --pets 0.2 --chat 0 --seed 1`; 20 s
  scenarios; 2 runs per config, 1 run for the `--cpu 4` configs; warm local
  sheet cache.
- **Machine:** nothing else CPU-heavy was running (no build, server or load
  test). A system file-system daemon used about one core of ten throughout,
  in both the baseline and this run.
- **Raw data (outside the repo):** `$HOME/phaser-perf/runs/world-after-<config>.json`
  next to the baseline's `world-baseline-<config>.json`. Tables are generated
  by `$HOME/phaser-perf/after-tables.js`.
- The synthetic crowd still sends positions through the room state, so the
  compact movement channel (MOVEMENT_CHANNEL.md) is not exercised by these
  runs. Its browser numbers are in that doc.

Values are `before → after (change)`, medians of the runs.

### Read this before the timing columns

At 1x CPU every config in both builds holds 60 fps, so frame percentiles say
nothing. The baseline used **busy %** and **script ms/frame** instead, but this
run shows those are unreliable when the page is lightly loaded:

- After, phone 150 cluster at rest: **22.4% busy at 1x, but 11.7% busy at
  `--cpu 4`**. The throttled run did 4x less work per unit of CPU and still
  came out cheaper.
- After, at 1x: phone 300 cluster costs more than phone 600 cluster (31.3% vs
  27.4% busy), and desktop 150 more than desktop 600 (28.8% vs 11.9%), with
  far fewer draw calls and players. The two runs of each config agree with
  each other.
- _Inferred:_ at low load the host runs the renderer on slower cores or at a
  lower clock, so ms per frame grows when the work shrinks. Other local
  benchmarks on this Mac have shown the same bimodal CPU.

So the **`--cpu 4` rows are the timing result**. Counts (draw calls, binds,
textures, allocation, display list) are reliable at any load. The 1x busy %
rows are kept for completeness. Several of them got worse (phone 300, desktop
150, phone 600 spread is flat), and that contradicts the throttled runs.

## Headline (MEASURED)

| metric                                            | before | after  | change |
| ------------------------------------------------- | ------ | ------ | ------ |
| phone 600 cluster, `--cpu 4`, rest: busy %        | 97.6   | 29.8   | -69%   |
| same: script ms/frame                             | 16.04  | 4.63   | -71%   |
| same: frames over 16.7 ms in 20 s                 | 20     | 0      | gone   |
| same, walk: frames over 16.7 ms                   | 7      | 0      | gone   |
| desktop 600 cluster, `--cpu 4`, rest: busy %      | 88.6   | 35.6   | -60%   |
| phone 600 cluster: draw calls per frame           | 2,187  | 91     | -96%   |
| phone 600 cluster: texture binds per frame        | 2,187  | 642    | -71%   |
| phone 600 spread (60 players in view): draw calls | 2,161  | 29     | -99%   |
| phone 600 cluster: allocation MB/s at rest        | 78.9   | 30.6   | -61%   |
| phone 600 cluster: estimated GPU MB               | 320    | 203    | -36%   |
| phone 600 cluster: Phaser texture MB              | 264    | 109    | -58%   |
| phone 600, `--cpu 4`: join to all sheets showing  | 11.8 s | 6.0 s  | -49%   |
| switch back into a 600 Plaza: worst frame         | 600 ms | 117 ms | -80%   |
| canvas backing at DPR 3 phone / DPR 2 desktop     | CSS px | 2x CSS | crisp  |

## Results

### Static state after the join settles

| config              | GL textures        | GL texture MB    | est. GPU MB      | Phaser texture MB | global anims       | interactive      | update list          | Bumpkin sheet requests |
| ------------------- | ------------------ | ---------------- | ---------------- | ----------------- | ------------------ | ---------------- | -------------------- | ---------------------- |
| phone 50 cluster    | 268 → 176 (-34%)   | 104 → 81 (-23%)  | 132 → 130 (-2%)  | 82 → 45 (-46%)    | 218 → 68 (-69%)    | 108 → 58 (-46%)  | 459 → 367 (-20%)     | 65 → 22 (-66%)         |
| phone 150 cluster   | 433 → 320 (-26%)   | 139 → 94 (-32%)  | 166 → 143 (-14%) | 115 → 57 (-51%)   | 383 → 152 (-60%)   | 228 → 78 (-66%)  | 822 → 627 (-24%)     | 105 → 42 (-60%)        |
| phone 300 cluster   | 676 → 534 (-21%)   | 190 → 115 (-40%) | 217 → 163 (-25%) | 165 → 75 (-55%)   | 626 → 278 (-56%)   | 408 → 108 (-74%) | 1,359 → 1,017 (-25%) | 165 → 72 (-56%)        |
| phone 600 cluster   | 1,157 → 955 (-17%) | 293 → 155 (-47%) | 320 → 203 (-36%) | 264 → 109 (-58%)  | 1,108 → 514 (-54%) | 768 → 168 (-78%) | 2,459 → 1,817 (-26%) | 287 → 132 (-54%)       |
| phone 600 spread    | 1,154 → 954 (-17%) | 290 → 155 (-47%) | 318 → 203 (-36%) | 261 → 109 (-58%)  | 1,102 → 514 (-53%) | 768 → 168 (-78%) | 2,459 → 1,817 (-26%) | 285 → 132 (-54%)       |
| desktop 150 cluster | 481 → 329 (-32%)   | 263 → 199 (-24%) | 421 → 380 (-10%) | 116 → 57 (-51%)   | 388 → 148 (-62%)   | 227 → 77 (-66%)  | 820 → 588 (-28%)     | 107 → 42 (-61%)        |
| desktop 600 cluster | 1,205 → 962 (-20%) | 415 → 262 (-37%) | 573 → 444 (-23%) | 263 → 109 (-58%)  | 1,103 → 512 (-54%) | 767 → 167 (-78%) | 2,463 → 1,778 (-28%) | 285 → 132 (-54%)       |

- The display list is about the same size (3,326 → 3,305 at 600) and there are
  still **601 Text objects** at 600. Crowd detail hides most names (only 1-9 are
  drawn in a cluster), but every player still owns a name Text and its canvas
  texture.
- JS heap after the join is unchanged within noise (187 → 186 MB at phone 600).
- Phone renderer: `MobilePipeline` on a 390x844 canvas at zoom 3 →
  `MultiPipeline` on 780x1688 at zoom 6 (DPR capped at 2 on coarse pointers).
  Desktop: 1440x900 at zoom 4 → 2880x1800 at zoom 8. The larger drawing
  buffer is included in "est. GPU MB", which still went down.

### Join (ms from navigation start, warm local sheet cache)

| config                         | scene running        | 90% sheets            | all sheets            |
| ------------------------------ | -------------------- | --------------------- | --------------------- |
| phone 50 cluster               | 1,683 → 1,918 (+14%) | 2,058 → 2,158 (+5%)   | 2,058 → 2,208 (+7%)   |
| phone 150 cluster              | 1,774 → 1,826 (+3%)  | 2,710 → 2,359 (-13%)  | 2,710 → 2,359 (-13%)  |
| phone 300 cluster              | 1,859 → 1,683 (-9%)  | 2,908 → 3,560 (+22%)  | 2,959 → 4,009 (+35%)  |
| phone 600 cluster              | 1,977 → 1,778 (-10%) | 5,063 → 2,960 (-42%)  | 5,163 → 2,960 (-43%)  |
| phone 600 spread               | 1,858 → 2,001 (+8%)  | 3,711 → 2,911 (-22%)  | 3,811 → 3,011 (-21%)  |
| desktop 150 cluster            | 1,695 → 1,973 (+16%) | 1,961 → 2,172 (+11%)  | 1,961 → 2,172 (+11%)  |
| desktop 600 cluster            | 1,748 → 1,622 (-7%)  | 2,912 → 2,161 (-26%)  | 2,912 → 2,211 (-24%)  |
| phone 150 cluster, `--cpu 4`   | 4,145 → 4,239 (+2%)  | 6,125 → 4,715 (-23%)  | 6,125 → 4,715 (-23%)  |
| phone 600 cluster, `--cpu 4`   | 4,153 → 4,371 (+5%)  | 11,557 → 5,914 (-49%) | 11,820 → 6,014 (-49%) |
| desktop 600 cluster, `--cpu 4` | 4,025 → 3,791 (-6%)  | 6,874 → 5,331 (-22%)  | 7,034 → 5,422 (-23%)  |

All joins completed (600/600 sheets showing). Large crowds join faster: half
the sheet requests and smaller first sheets. Small crowds at 1x are flat to
slightly slower; phone 300 is 1 s slower in both runs. _Inferred:_ the queue
caps loads at 4 at once on phone, so a crowd whose sheets all came from cache
at once before now waits in line. This uses the warm local cache. On the real
network the cap is the point, because bursts fail (BASELINE.md, Join).

### Rest (20 s)

| config                         | frames >16.7 | busy %                 | script ms/frame         | draw calls p50    | texture binds p50  | alloc MB/s         |
| ------------------------------ | ------------ | ---------------------- | ----------------------- | ----------------- | ------------------ | ------------------ |
| phone 50 cluster               | 0 → 0        | 22.1 → 16.2 (-27%)     | 3.34 → 2.27 (-32%)      | 287 → 15 (-95%)   | 287 → 107 (-63%)   | 18.3 → 12.7 (-30%) |
| phone 150 cluster              | 0 → 0        | 26.8 → 22.4 (-16%)     | 4.15 → 3.24 (-22%)      | 632 → 28 (-96%)   | 632 → 202 (-68%)   | 28.6 → 15.9 (-44%) |
| phone 300 cluster              | 0 → 0        | 21.6 → 31.3 (+45%)\*   | 3.44 → 4.72 (+37%)\*    | 1,145 → 49 (-96%) | 1,145 → 347 (-70%) | 45.7 → 20.6 (-55%) |
| phone 600 cluster              | 0 → 0        | 35.2 → 27.4 (-22%)     | 5.64 → 4.33 (-23%)      | 2,187 → 91 (-96%) | 2,187 → 642 (-71%) | 78.9 → 30.6 (-61%) |
| phone 600 spread               | 0 → 0        | 30.6 → 30.3 (-1%)\*    | 4.96 → 4.60 (-7%)\*     | 2,161 → 29 (-99%) | 2,161 → 208 (-90%) | 80.0 → 17.9 (-78%) |
| desktop 150 cluster            | 0 → 0        | 28.0 → 28.8 (+3%)\*    | 4.34 → 4.25 (-2%)\*     | 28 → 13 (-54%)    | 434 → 193 (-55%)   | 27.8 → 18.8 (-32%) |
| desktop 600 cluster            | 0 → 0        | 31.7 → 11.9 (-62%)     | 5.12 → 1.83 (-64%)      | 102 → 44 (-57%)   | 1,591 → 662 (-58%) | 73.2 → 34.3 (-53%) |
| phone 150 cluster, `--cpu 4`   | 0 → 0        | 23.8 → 11.7 (-51%)     | 3.70 → 1.71 (-54%)      | 631 → 28 (-96%)   | 631 → 202 (-68%)   | 28.7 → 15.9 (-44%) |
| phone 600 cluster, `--cpu 4`   | **20 → 0**   | **97.6 → 29.8 (-69%)** | **16.04 → 4.63 (-71%)** | 2,187 → 95 (-96%) | 2,187 → 669 (-69%) | 78.4 → 31.4 (-60%) |
| desktop 600 cluster, `--cpu 4` | 0 → 0        | 88.6 → 35.6 (-60%)     | 14.34 → 5.60 (-61%)     | 102 → 44 (-57%)   | 1,589 → 658 (-59%) | 72.9 → 34.4 (-53%) |

\* Light-load 1x rows, see "Read this before the timing columns". The phone
600 cluster `--cpu 4` p99 went from 33.3 ms to 16.8 ms.

### Walk (20 s)

| config                         | frames >16.7 | busy %                 | script ms/frame         | draw calls p50    | alloc MB/s         |
| ------------------------------ | ------------ | ---------------------- | ----------------------- | ----------------- | ------------------ |
| phone 50 cluster               | 0 → 0        | 20.8 → 16.0 (-23%)     | 3.14 → 2.25 (-28%)      | 287 → 15 (-95%)   | 22.2 → 14.5 (-35%) |
| phone 150 cluster              | 0 → 0        | 26.1 → 24.5 (-6%)      | 4.04 → 3.53 (-13%)      | 632 → 25 (-96%)   | 32.9 → 17.1 (-48%) |
| phone 300 cluster              | 0 → 0        | 21.2 → 27.6 (+30%)\*   | 3.36 → 4.12 (+23%)\*    | 1,145 → 28 (-98%) | 50.7 → 19.1 (-62%) |
| phone 600 cluster              | 0 → 0        | 35.7 → 27.0 (-24%)     | 5.71 → 4.23 (-26%)      | 2,187 → 70 (-97%) | 85.1 → 29.2 (-66%) |
| phone 600 spread               | 0 → 0        | 30.3 → 30.2 (0%)\*     | 4.90 → 4.59 (-6%)\*     | 2,163 → 26 (-99%) | 86.1 → 19.8 (-77%) |
| desktop 150 cluster            | 0.5 → 0      | 25.8 → 27.9 (+8%)\*    | 3.65 → 4.17 (+14%)\*    | 28 → 14 (-50%)    | 34.6 → 19.3 (-44%) |
| desktop 600 cluster            | 0 → 0        | 30.9 → 19.1 (-38%)     | 5.01 → 2.95 (-41%)      | 102 → 43 (-58%)   | 79.7 → 32.1 (-60%) |
| phone 150 cluster, `--cpu 4`   | 0 → 0        | 23.4 → 10.4 (-56%)     | 3.65 → 1.49 (-59%)      | 631 → 20 (-97%)   | 32.9 → 16.6 (-50%) |
| phone 600 cluster, `--cpu 4`   | **7 → 0**    | **87.7 → 25.5 (-71%)** | **14.29 → 3.94 (-72%)** | 2,187 → 68 (-97%) | 85.6 → 27.6 (-68%) |
| desktop 600 cluster, `--cpu 4` | 1 → 0        | 87.5 → 34.8 (-60%)     | 14.16 → 5.46 (-61%)     | 102 → 44 (-57%)   | 83.5 → 35.0 (-58%) |

Walk routes differ between runs (colliders in the crowd). Travel in world px,
before → after: phone 600 cluster 205/167 → 319/247, desktop 600 cluster
231/436 → 231/437, phone 600 spread 338/338 → 468/411.

### Scene switch at 600 (Plaza to Beach, 2 s pause, back to Plaza)

Legs are the page's own clock (the rig's `sceneMs`, and `allSheetsMs` for the
back leg), per run, from the same baseline runs as BASELINE.md. BASELINE.md's
switch table gives the rig's `wallMs` instead, which adds the rig's own
overhead (its 200 ms poll step and the navigation call, 100-150 ms in these
runs): phone 408/258 ms and desktop 205/257 ms there are these runs' 302/108
and 101/118 ms here.

| config              | out leg (ms)      | back leg, all sheets (ms) | worst frame (ms)  | frames >33 | longest task (ms) | GL texture uploads (MB)     |
| ------------------- | ----------------- | ------------------------- | ----------------- | ---------- | ----------------- | --------------------------- |
| phone 600 cluster   | 302/302 → 320/313 | 108/108 → 161/154         | 600/600 → 117/117 | 2 → 1      | 89, 88 → 129, 122 | 2,487 (37.7) → 1,871 (25.1) |
| desktop 600 cluster | 101/101 → 202/201 | 118/107 → 160/129         | 583/600 → 117/117 | 2 → 1      | 98, 91 → 126, 116 | 2,489 (36.3) → 1,873 (34.1) |

- The ~600 ms stall on re-entering a full Plaza is down to one 117 ms frame,
  in every run. That frame is now mostly JS (longest task 116-129 ms), where
  before it was mostly outside JS.
- On the page clock, the back leg (Plaza running with all 600 sheets
  showing) is about 50 ms slower: sheets go through the capped queue. The
  desktop out leg is 100 ms slower (101 → 202 ms). Both are measured, cause
  not traced.
- 1,871 texture uploads remain on re-entry: about 600 of them are name Text
  canvases, recreated for every player on every visit (see the memory check).
- After the switch the rig's player respawns where nobody is in view, so the
  frame pacer idles and draw calls p50 is 0 for that window. The switch
  scenario's busy % is not comparable and is left out.

## Memory growth: join, 6 scene switches, leave (MEASURED)

Script: `scripts/world-memory.js` (new). It joins the Plaza with crowd 600
(cluster, same crowd flags), switches Plaza → Beach → Plaza six times (three
round trips, ending in the Plaza), then leaves the world for the farm route.
Each checkpoint waits 3 s and forces three GCs over CDP. Raw:
`$HOME/phaser-perf/runs/mem-{before,after}-{phone,desktop}-600.json`.

| checkpoint (phone) | heap MB       | JS listeners  | GL textures (MB)          | Phaser texture keys (MB)  | 96x64 Bumpkin sheets | global anims |
| ------------------ | ------------- | ------------- | ------------------------- | ------------------------- | -------------------- | ------------ |
| joined Plaza       | 113.6 → 105.7 | 2,082 → 1,627 | 1,157 (293) → 954 (155)   | 1,094 (264) → 939 (109)   | 284 → 129            | 1,108 → 512  |
| after round trip 1 | 115.4 → 107.6 | 2,304 → 1,804 | 1,234 (311) → 1,016 (160) | 1,171 (282) → 1,001 (114) | 308 → 138            | 1,188 → 540  |
| after round trip 2 | 115.5 → 109.0 | 2,319 → 1,838 | 1,239 (312) → 1,028 (164) | 1,176 (284) → 1,013 (119) | 310 → 147            | 1,197 → 561  |
| after round trip 3 | 116.6 → 109.3 | 2,361 → 1,876 | 1,250 (317) → 1,040 (169) | 1,187 (288) → 1,025 (124) | 316 → 156            | 1,218 → 582  |
| left world, +5 s   | 77.3 → 71.8   | 978 → 978     | 158 (52) → 150 (52)       | world game destroyed      | -                    | -            |
| left world, +40 s  | 77.5 → 72.1   | 978 → 978     | 158 (52) → 150 (52)       | -                         | -                    | -            |

Desktop shows the same pattern: after build 105.7 → 108.2 MB heap over three
round trips and 71.5 MB after leaving (before build: 110.9 → 115.0, then
77.1 MB). GL textures 962 → 1,046 in the Plaza, 166 after leaving in both
builds.

- **No leak past the world session.** Leaving destroys the world game. Heap,
  listeners and GL textures drop to the farm's level in both builds and stay
  there 40 s later. The after build sits about 5 MB lower.
- **Within the session, every round trip adds about 12 texture keys, 9
  Bumpkin sheets, 21 animations, 4.7 MB of GL texture and 1-2 MB of heap**, in
  both builds. A key diff between round trip 1 and 3 (after build) names the
  source. The new keys belong to 5 outfits, each with base, `-2`, `-5` and
  `watering-` sheets plus their animations. Those are the Plaza's Design
  Showcase gardeners. In art mode their designs are re-rolled from random NPC
  outfits on every Plaza load, and their sheets are never freed (they are not
  outfit-ledger managed). _Inferred:_ with a real API the same three designs
  come back each visit, so this growth stops after the first visit, and it is
  bounded by the NPC outfit count in art mode.
- About 600 name Text textures are destroyed and recreated on every Plaza
  visit (601 keys gone, about 600 new between round trips). They don't
  accumulate, but they are most of the re-entry texture uploads.
- The 30 s outfit grace keeps the crowd's outfits through a quick Beach round
  trip, as designed: the Bumpkin sheet count grows only by the gardeners'
  sheets, so the crowd's sheets were reused, not reloaded.

## Crisp text: before / after screenshots

Taken with the seeded-spawn shot script (`$HOME/phaser-perf/phase1-shots.js`,
crowd 50, cluster, standing still), same framing in both builds. Each has
`-full`, `-crop` (220x120 CSS px around the local player) and `-crop-x4`
(nearest-neighbour 4x):

| viewport                 | before                                       | after                                     |
| ------------------------ | -------------------------------------------- | ----------------------------------------- |
| phone 375x812, DPR 3     | `shots/before-phone-375-dpr3-*.png`          | `shots/after-phone-375-dpr3-*.png`        |
| desktop 1440x900, DPR 1  | `shots/before-desktop-1440-dpr1-*.png`       | `shots/after-desktop-1440-dpr1-*.png`     |
| desktop, DPR 1.25        | `shots/before-desktop-1440-dpr1.25-*.png`    | `shots/after-desktop-1440-dpr1.25-*.png`  |
| desktop, DPR 1.5         | `shots/before-desktop-1440-dpr1.5-*.png`     | `shots/after-desktop-1440-dpr1.5-*.png`   |
| desktop, DPR 2           | `shots/before-desktop-1440-dpr2-*.png`       | `shots/after-desktop-1440-dpr2-*.png`     |
| rig, phone 600 cluster   | `shots/baseline-run-phone-600-cluster.png`   | `shots/after-run-phone-600-cluster.png`   |
| rig, desktop 600 cluster | `shots/baseline-run-desktop-600-cluster.png` | `shots/after-run-desktop-600-cluster.png` |

All paths are under `$HOME/phaser-perf/`, outside the repo.

| viewport          | backing before → after | camera zoom before → after | name text before → after                 |
| ----------------- | ---------------------- | -------------------------- | ---------------------------------------- |
| phone, DPR 3      | 375x812 → 750x1624     | 3 → 6                      | 4px monospace, res 4 → 20px Basic, res 2 |
| desktop, DPR 1    | 1440x900 → 1440x900    | 4 → 4                      | 4px monospace, res 4 → 24px Basic, res 1 |
| desktop, DPR 1.25 | 1440x900 → 1800x1125   | 4 → 5                      | → 24px Basic, res 1.25                   |
| desktop, DPR 1.5  | 1440x900 → 2160x1350   | 4 → 6                      | → 24px Basic, res 1.5                    |
| desktop, DPR 2    | 1440x900 → 2880x1800   | 4 → 8                      | → 24px Basic, res 2                      |

In the after x4 crops every art pixel is an even block at DPR 1.25 and 3, and
names are hard-edged pixel text in the game font. The before crops show
uneven duplicated rows and smeared monospace names. `camera.roundPixels` reads
false in both. In the after build that is intended: snapping is done by the
true-scroll helper, and the game config sets `roundPixels`.

One thing the after crops show: a name can be drawn behind a neighbouring
Bumpkin ("…wd_25" is half hidden under a sprite in both crops), because a
name sits at its owner's depth. Not measured further.

## Remaining client bottlenecks (from attribution)

CPU attribution is the rig's profiling pass (V8 CPU profile plus sampling heap
profile, source-mapped). **Desktop 600 cluster, rest** is the reliable
profile: on phone the pass runs after the switch scenario, when the respawned
player has nobody in view, so phone's after-profile is not like for like.
Sampled JS on desktop 600 rest: **3.30-3.67 → 2.55-2.68 ms/frame** at 1x (the
light-load caveat applies to the absolute value).

| rank | subsystem (desktop 600 cluster, rest, after)                                     | ms/frame (share of JS) | lever                                                                              |
| ---- | -------------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------- |
| 1    | Tilemap: layer render 0.41 + `RunCull` 0.16                                      | 0.57 (22%)             | Was 0.25-0.31 before at half the zoom. Fewer or pre-baked static layers            |
| 2    | `renderRoster` per-player pass (callback self 0.36)                              | 0.47 (18%)             | Runs interpolation for all 600, including culled; sample culled players less often |
| 3    | Bumpkin `Container` render                                                       | 0.34 (13%)             | Atlas pages (item 18) cut binds; fewer sprites per Bumpkin                         |
| 4    | UpdateList (sprite anims, particles)                                             | 0.26 (10%)             | Culled sprites are paused; remaining cost is in-view animations                    |
| 5    | Arcade `World.update` (about 190 static and NPC bodies, RTree rebuilt per frame) | 0.16 (6%)              | Static bodies in a static group, or `useTree` off; also the top allocator on phone |
| 6    | `DisplayList.depthSort`                                                          | 0.11-0.12 (4.5%)       | Minor                                                                              |
| -    | synthetic room tick (rig only, not game code)                                    | 0.09 (3.5%)            | -                                                                                  |

**Allocation:** sampled 20 MB/s on desktop 600 rest (was 78). 87% is Phaser:
`batchSprite` 24%, `batchTexture` 19%. App code is about 2.6 MB/s, mostly the
roster callback. On phone the Arcade RTree rebuild (`_build`,
`compareMinX/Y`) is 40% of what is left at rest.

**Other remaining costs, ranked:**

1. **Phone texture binds:** 642 per frame at 600 cluster even though draw
   calls are 91. Every Bumpkin sheet is its own texture. Item 18 (shared atlas
   pages, design note in the phase 2b results) is the lever.
2. **Name Text objects:** 601 still exist at 600 while only up to 12 (phone)
   or 30 (desktop) are shown. Each has a canvas texture, and all are rebuilt
   on every Plaza visit (about 600 of the 1,871 re-entry uploads). Creating a
   name only when crowd detail first shows it would remove both.
3. **Re-entry frame:** 117 ms, now mostly one JS task (player rebuild).
   Spreading player creation over a few frames would split it.
4. **Showcase gardener sheets** are not freed within a world session (see the
   memory check). Bounded in production, but they could go through the
   outfit ledger.
5. **Small-crowd join on the warm cache** is 0.2-1 s slower than before
   (phone 300: +1 s). It comes from the load cap; tune the cap if real-network
   joins allow it.

## Where this contradicts earlier reports

- **1x busy % is not a reliable cost measure on this host at low load.** The
  baseline's "phone 150 vs 300 at 1x: 300 came out cheaper" and its flagged
  throttled phone-150 run show the same effect. Use `--cpu 4` rows or counts.
- Phase 2b reported phone 600 `--cpu 4` busy 40.4% at rest; this run measured
  29.8% on the final tree (single run each, different day's machine state).
  Phase 2a reported desktop 600 rest busy 12.2%; this run agrees (11.9%).

## Not covered

- Real phones and real mobile GPUs. `--cpu 4` throttles the CPU only.
- 600 distinct outfits (unique 1) in the matrix: same as the baseline, the
  matrix is 120 outfits. Phase 2b's unique-1 runs are the reference.
- The compact movement channel in the rig (the synthetic room still uses room
  state positions), chat bubbles (`--chat 0`), and the club house.
- Cold-network joins after the change. The warm local cache hides network time.

## Final tree and zoom (2026-12-14, later the same day)

The matrix above was built before three review fixes and before player zoom
(RESULTS.md section 1). This section re-measures the **final tree**
(`dist-world-zoom`, a production art-mode build of the whole worktree,
including the fixes and zoom) and the cost of zooming out.

**Method.** Same rig, crowd flags and machine as above, all `--cpu 4`, 600
players, cluster layout. To separate code changes from machine drift, the
build the matrix used (`dist-world-after`, "matrix build") was run again,
**interleaved** with the final tree: matrix build, final, final at min zoom,
then the same for desktop, for 3 rounds. Round 1 is dropped: another headless
browser on this Mac ran during parts of it. Rounds 2 and 3 are clean (a
per-second process sampler saw only the rig's browser in round 3; round 2 ran
after the other browser had stopped). Values are the two runs' medians, with
both runs in brackets where they spread. Min zoom is forced with the rig's new
`--user-zoom min` (BaseScene `setUserZoom`, right after the join). Raw:
`$HOME/phaser-perf/runs/final2/`.

### Final tree vs the matrix build, same session (MEASURED)

| config, `--cpu 4` | metric                  | matrix build      | final tree        |
| ----------------- | ----------------------- | ----------------- | ----------------- |
| phone 600, rest   | frames over 16.7 / 20 s | 1, 0              | 0, 0              |
|                   | busy %                  | 32.9 (36.4, 29.4) | 30.3 (31.3, 29.3) |
|                   | script ms/frame         | 5.12              | 4.71              |
|                   | draw calls / binds p50  | 92 / 647          | 96 / 680          |
|                   | alloc MB/s              | 30.7              | 31.4              |
| phone 600, walk   | frames over 16.7 / 20 s | 0, 0              | 0, 0              |
| desktop 600, rest | frames over 16.7 / 20 s | 0, 0              | 0, 1              |
|                   | busy %                  | 34.7              | 36.8              |
|                   | script ms/frame         | 5.43              | 5.76              |
|                   | draw calls / binds p50  | 44 / 659          | 45 / 676          |
|                   | alloc MB/s              | 34.4              | 34.5              |
| both, after join  | Bumpkin sheet requests  | 132               | 189               |
|                   | Phaser texture MB       | 109.4             | 137.1             |
|                   | est. GPU MB (phone)     | 203.5             | 231.1             |
|                   | est. GPU MB (desktop)   | 444.0             | 471.6             |
|                   | global animations       | 514               | 628               |
| phone, join       | all sheets showing (s)  | 6.1, 5.6          | 6.1, 6.1          |
| desktop, join     | all sheets showing (s)  | 5.4, 5.1          | 5.8, 5.7          |

- **Timing: no measurable change.** Every difference is inside the
  run-to-run spread (the matrix build's own phone runs differ by 7 points of
  busy %). Walk busy % is not compared: in one run of each build the walk left
  the crowd (0-2 players in view at the end).
- The matrix build re-measured today gives phone rest 32.9% busy where the
  matrix recorded 29.8% (one run) and desktop 34.7% where it recorded 35.6%.
  So the matrix's `--cpu 4` rows still hold, within about 3 points.
- **Counts did change: +57 Bumpkin sheet requests, +27.6 MB of Phaser
  texture, +114 animations.** A request breakdown on both builds (desktop,
  600 cluster) shows 19 more of each sheet: base, wave/jump and dig/drilling.
  _Inferred:_ these are the Plaza's NPCs. Before the review fix for outfits
  requested while a scene is being created, they never got their sheets in
  the matrix build. So the matrix undercounted, and the final tree's
  189 / 137 MB is the right after value. 27.6 MB matches 19 x (17 + 19 + 22)
  frames of 96x64 RGBA (27.1 MB). Every NPC now also loads its wave and dig
  sheets up front (BumpkinContainer: non-crowd Bumpkins load "-2" and "-5"
  after the base sheet). That is 38 of the 57 requests and about 19 MB that
  Plaza NPCs may never play.

### Cost of zooming out (MEASURED unless marked)

Min zoom: phone (390x844, worldScale 3) 0.549, camera zoom 6 → 3.30. The map
height limits it: 844 / (3 x 512). Desktop (1440x900, DPR 2) 0.5, camera
zoom 8 → 4.

| `--cpu 4`, rest, final tree     | phone 600 cluster  | phone 600 spread   | desktop 600 cluster |
| ------------------------------- | ------------------ | ------------------ | ------------------- |
| frames over 16.7 ms / 20 s      | 0 → 0              | 0 → 0              | 0.5 → 0             |
| p99 frame (ms)                  | 16.8 → 16.8        | 16.8 → 16.8        | 16.8 → 16.8         |
| busy %                          | 30.3 → 33.9 (+12%) | 16.9 → 25.4 (+50%) | 36.8 → 42.0 (+14%)  |
| script ms/frame                 | 4.71 → 5.31        | 2.54 → 3.93        | 5.76 → 6.63         |
| draw calls p50                  | 96 → 99            | 31 → 55            | 45 → 46             |
| texture binds p50               | 680 → 701          | 229 → 397          | 676 → 678           |
| alloc MB/s                      | 31.4 → 46.0        | 18.0 → 36.1        | 34.5 → 46.0         |
| players visible (view + margin) | 577 → 600          | 115 → 275          | 599 → 600           |
| players in camera view          | 479 → 592          | 69 → 188           | 587 → 600           |
| full detail                     | 16 → 16            | 17 → 16            | 40 → 40             |
| names drawn                     | 2 → 1.5            | 10.5 → 4.5         | 3.5 → 3             |
| Bumpkin sheets requested        | 189 → 189 (186)    | 186 → 188          | 189 → 188           |

Phone 600 cluster walk at min zoom: 0 frames over, 32.6% busy, 5.12 ms
script, 99 draw calls, 700 binds, 47.0 MB/s, 599 visible, 16 full detail,
2.5 names. The zoom-1 walk is not comparable (it leaves the crowd). Spread is
2 runs of each, also interleaved.

- **Min zoom stays inside the frame budget.** No frame over 16.7 ms in any
  run, p99 unchanged, script at most 6.6 ms/frame with the CPU throttled 4x.
  No change to the min zoom or to crowd detail is proposed.
- **Crowd detail and the outfit budget hold.** Full detail stays at 16 / 40,
  names drawn stay at 1-5, and the requested outfit sheets do not grow,
  because the budgets count the nearest players, not the area in view.
- **Cluster: the extra cost is the tilemap, not the players.** Almost all 600
  players are already in view at zoom 1. A profiled pass (desktop rest, one
  run at each zoom): sampled JS 359 → 439 ms/s (+1.3 ms/frame) and sampled
  allocation 35.1 → 47.5 MB/s. About 65 of the +80 ms/s is Phaser's tile
  layer: tile batching (`batchTexture` +24, `batchQuad` +9, `setQuad` +7), the
  tile cull loop (+14) and the tilemap layer renderer (+11). Most of the extra
  allocation is in the same functions (+12 MB/s). The roster and player code
  did not grow. _Inferred:_ about 4x the tiles are in view at half zoom. The
  build has no source maps, so these functions were named from the minified
  Phaser chunk at the profile's line and column.
- **Spread: players in view grow 2.7x** (69 → 188), and with them draw calls,
  binds and allocation (2x). It is still cheaper than the cluster at zoom 1.
- _Inferred:_ if a real phone needs headroom at min zoom, pre-bake the static
  tile layers (ranked first in "Remaining client bottlenecks"). That cuts the
  part of the cost that scales with zoom. A higher min zoom would trade
  view for frame time, but these runs give no reason to raise it.

Not covered: real phones and mobile GPUs (`--cpu 4` throttles the CPU only),
GPU fill cost at the larger view, and zoom in other scenes.
