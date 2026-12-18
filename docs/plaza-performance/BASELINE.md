# Plaza client baseline

Recorded 2026-12-14 on the unmodified world code (SPEC.md item 3). The only
code changes in the build are the art-mode synthetic crowd and the dev hooks
from items 1 and 2 (`src/features/world/dev/`). Every later PR reports its
change against these numbers, using the same rig and the same flags.

The after-change numbers, side by side with these, are in
[AFTER.md](AFTER.md); the handover summary is [RESULTS.md](RESULTS.md).

## How it was measured

- **Build:** a production art-mode build (`VITE_API_URL=`, `vite build --sourcemap`)
  served on `localhost:4173` by the farm rig's `serve.js`.
- **Browser:** headless Chrome for Testing (Playwright Chromium) on the real GPU
  (ANGLE Metal, Apple M5, macOS). Vsync caps it at 60 Hz. The GPU is the host's, not a phone's.
- **Profiles:** `phone` is 390x844 CSS px, DPR 3, mobile UA, touch. `desktop` is 1440x900, DPR 2.
- **Crowd:** `--moving 0.5 --unique 0.2 --aura 0.1 --pets 0.2 --chat 0 --seed 1`.
  So 600 players wear 120 distinct outfits. `cluster` centres the crowd on the
  Plaza statue spawn; `spread` spreads it over the map.
- **Scenarios:** 20 s each. `rest` has no input. `walk` holds the arrow keys.
  `switch` goes Plaza to Beach and back.
- **Runs:** 2 per config (median shown, range in brackets). The `--cpu 4`
  configs ran once.
- **Sprite sheets:** served from the rig's warm disk cache, so join times leave out
  network time (see "Join" below for the cold numbers).
- **Attribution:** a separate pass after the timed scenarios records a V8 CPU
  profile (200 µs sampling) and a sampling heap profile, mapped to source functions
  through the build's source maps. Run it with
  `world-rig.js --profile-scenarios rest,walk` (new in this change; code in
  `scripts/cpu-profile.js`).
- **Raw data:** one JSON per config in `$HOME/phaser-perf/runs/world-baseline-<config>.json`,
  outside the repo. Reproduce with the commands in `scripts/README.md` and the
  flags above.

**Reading the numbers.** At 1x CPU this machine holds 60 fps in every config, so
frame percentiles are flat at 16.7 ms. Compare cost through **busy %**, **script ms
per frame**, **draw calls** and **allocation**, or use the `--cpu 4` rows, which
do drop frames. Timing metrics move a few percent between runs (phone 150 vs 300
at 1x shows it: 300 came out cheaper in busy %). Counts (draw calls, textures,
display list) repeat exactly.

## Results

### Static state after the join settles

| config              | players ready / in camera | GL textures | GL texture MB | est. GPU MB | Phaser texture keys | display list total / top level | Text objects | interactive objects | JS heap MB |
| ------------------- | ------------------------- | ----------- | ------------- | ----------- | ------------------- | ------------------------------ | ------------ | ------------------- | ---------- |
| phone 50 cluster    | 50 / 26                   | 268         | 104.2         | 131.8       | 205                 | 666 / 391                      | 51           | 108                 | 167        |
| phone 150 cluster   | 150 / 133                 | 433         | 138.5         | 166.0       | 370                 | 1,149 / 532                    | 151          | 228                 | 176        |
| phone 300 cluster   | 300 / 238                 | 676         | 189.9         | 217.4       | 613                 | 1,866 / 741                    | 301          | 408                 | 204        |
| phone 600 cluster   | 600 / 408                 | 1,157       | 292.6         | 320.1       | 1,094               | 3,326 / 1,161                  | 601          | 768                 | 187        |
| phone 600 spread    | 600 / 60                  | 1,154       | 290.4         | 317.9       | 1,091               | 3,326 / 1,161                  | 601          | 768                 | 191        |
| desktop 150 cluster | 150 / 149                 | 481         | 262.6         | 420.8       | 370                 | 1,145 / 530                    | 151          | 227                 | 192        |
| desktop 600 cluster | 600 / 569                 | 1,205       | 415.2         | 573.5       | 1,094               | 3,328 / 1,161                  | 601          | 767                 | 192        |

At 600 the display list holds 1,714 Sprites, 763 Containers, 601 Text objects and
120 ParticleEmitters. The update list holds 2,459 objects. Name-text canvases
total 7.5 MB.

### Join (ms from navigation start, warm local sheet cache)

| config                         | scene running | all players exist | 90% sheets | all sheets |
| ------------------------------ | ------------- | ----------------- | ---------- | ---------- |
| phone 50 cluster               | 1,683         | 1,757             | 2,058      | 2,058      |
| phone 150 cluster              | 1,774         | 1,859             | 2,710      | 2,710      |
| phone 300 cluster              | 1,859         | 1,859             | 2,908      | 2,959      |
| phone 600 cluster              | 1,977         | 1,977             | 5,063      | 5,163      |
| phone 600 spread               | 1,858         | 1,904             | 3,711      | 3,811      |
| desktop 150 cluster            | 1,695         | 1,790             | 1,961      | 1,961      |
| desktop 600 cluster            | 1,748         | 1,813             | 2,912      | 2,912      |
| phone 600 cluster, `--cpu 4`   | 4,153         | 4,496             | 11,557     | 11,820     |
| desktop 600 cluster, `--cpu 4` | 4,025         | 4,410             | 6,874      | 7,034      |

At 600 players with 120 outfits the client asks for 287 Bumpkin sheets and 116 pet sheets.

**Cold sheets (single run per config, phone):** the cache was filled through the
same join, fetching 4 sheets at a time. Every player appeared at once, but the
last sheet arrived after 323 s for 600 cluster, 86 s for 150 and 13 s for 50.
Without a rate limit, a burst of a few hundred sheet requests mostly fails in the
browser and those players stay silhouettes (tooling run: 240 of 303 requests failed
at 50 unique outfits). Both point the same way as items 16 to 18.

### Rest (20 s)

| config                         | fps  | p50 / p95 / p99 / max ms      | frames >16.7 | long tasks | busy %           | script ms/frame | draw calls p50 | vertices p50 | texture binds p50 | alloc MB/s | alloc kB/frame |
| ------------------------------ | ---- | ----------------------------- | ------------ | ---------- | ---------------- | --------------- | -------------- | ------------ | ----------------- | ---------- | -------------- |
| phone 50 cluster               | 60   | 16.7 / 16.75 / 16.8 / 16.8    | 0            | 0          | 22.1             | 3.34            | 287            | 9,141        | 287               | 18.3       | 311            |
| phone 150 cluster              | 60   | 16.7 / 16.75 / 16.8 / 16.8    | 0            | 0          | 26.7             | 4.15            | 632            | 11,169       | 632               | 28.6       | 488            |
| phone 300 cluster              | 60   | 16.7 / 16.7 / 16.8 / 16.8     | 0            | 0          | 21.6             | 3.44            | 1,145          | 14,475       | 1,145             | 45.7       | 779            |
| phone 600 cluster              | 60   | 16.7 / 16.7 / 16.8 / 16.8     | 0            | 0          | 35.2 (33.3-37.0) | 5.64            | 2,187          | 20,643       | 2,187             | 78.9       | 1,346          |
| phone 600 spread               | 60   | 16.7 / 16.75 / 16.8 / 16.8    | 0            | 0          | 30.6             | 4.96            | 2,161          | 20,574       | 2,161             | 80.0       | 1,366          |
| desktop 150 cluster            | 60   | 16.7 / 16.75 / 16.8 / 16.8    | 0            | 0          | 28.0             | 4.34            | 28             | 14,463       | 434               | 27.8       | 475            |
| desktop 600 cluster            | 60   | 16.7 / 16.7 / 16.8 / 16.8     | 0            | 0          | 31.7             | 5.12            | 102            | 24,180       | 1,591             | 73.1       | 1,248          |
| phone 150 cluster, `--cpu 4`   | 60   | 16.7 / 16.8 / 16.8 / 16.8     | 0            | 0          | 23.8\*           | 3.70\*          | 631            | 11,322       | 631               | 28.7       | 490            |
| phone 600 cluster, `--cpu 4`   | 59.0 | 16.7 / 16.8 / **33.3** / 33.5 | **20**       | 0          | **97.6**         | **16.04**       | 2,187          | 20,802       | 2,187             | 78.4       | 1,361          |
| desktop 600 cluster, `--cpu 4` | 60   | 16.7 / 16.7 / 16.8 / 16.8     | 0            | 0          | 88.6             | 14.34           | 102            | 24,282       | 1,589             | 72.9       | 1,244          |

\* The throttled phone 150 run reports about the same busy % as unthrottled, but
its renderer process CPU went from 31% to 84%. Treat its busy % as unreliable.
The 600 rows did scale about 3x.

### Walk (20 s)

| config                         | fps   | p99 / max ms            | frames >16.7 | busy % | script ms/frame | draw calls p50 | alloc MB/s | alloc kB/frame | travel (world px) |
| ------------------------------ | ----- | ----------------------- | ------------ | ------ | --------------- | -------------- | ---------- | -------------- | ----------------- |
| phone 50 cluster               | 60    | 16.8 / 16.8             | 0            | 20.8   | 3.14            | 287            | 22.2       | 380            | -                 |
| phone 150 cluster              | 60    | 16.8 / 16.8             | 0            | 26.1   | 4.04            | 632            | 32.9       | 562            | -                 |
| phone 300 cluster              | 60    | 16.8 / 16.8             | 0            | 21.2   | 3.36            | 1,145          | 50.7       | 866            | -                 |
| phone 600 cluster              | 60    | 16.8 / 16.8             | 0            | 35.7   | 5.71            | 2,187          | 85.1       | 1,452          | 205 / 167         |
| phone 600 spread               | 60    | 16.8 / 16.8             | 0            | 30.3   | 4.90            | 2,163          | 86.1       | 1,470          | 338 / 338         |
| desktop 150 cluster            | 59.8  | 16.8 / 83 (one run 150) | 0.5          | 25.8   | 3.65            | 28             | 34.6       | 593            | -                 |
| desktop 600 cluster            | 60    | 16.8 / 16.8             | 0            | 30.9   | 5.01            | 102            | 79.7       | 1,361          | 231 / 436         |
| phone 600 cluster, `--cpu 4`   | 59.65 | 16.8 / 33.4             | 7            | 87.7   | 14.29           | 2,187          | 85.6       | 1,469          | 205               |
| desktop 600 cluster, `--cpu 4` | 59.95 | 16.8 / 33.2             | 1            | 87.5   | 14.16           | 102            | 83.5       | 1,426          | -                 |

In the crowded cluster the player often walks into colliders, so travel varies
between runs. It is recorded so later runs can be compared like for like.

### Scene switch at 600 (Plaza to Beach, 2 s pause, back to Plaza; 20 s window)

Legs are the rig's wall clock (`wallMs`: from the navigation call until its
poll sees the leg done). On the page's own clock (`sceneMs`, `allSheetsMs`)
the same runs are phone 302 / 108 ms and desktop 101 / 107-118 ms; AFTER.md
compares on that clock.

| config              | out leg (Beach running, loader idle) | back leg (Plaza running, all 600 sheets showing) | worst frame          | frames >33 ms | long tasks (max) | GL texture uploads in window |
| ------------------- | ------------------------------------ | ------------------------------------------------ | -------------------- | ------------- | ---------------- | ---------------------------- |
| phone 600 cluster   | 408 ms                               | 258 ms                                           | **600 ms**           | 2             | 1 (89 ms)        | 2,487 (37.7 MB)              |
| desktop 600 cluster | 205 ms                               | 257 ms                                           | **592 ms** (583-600) | 2             | 1 (98 ms)        | 2,489 (36.3 MB)              |

The 600 ms frame comes about 250 ms after the switch back to the Plaza, in both
runs on both profiles. The longest main-thread task in the window is about
90 ms, so most of that stall happens outside JS (see bottleneck 4).

### Where the frame time goes (CPU profile, 600 cluster, rest)

Sampled JS ms per frame, at 60 fps, 1x CPU. Inclusive time: everything under
that function counts.

| subsystem                                                                           | phone r1                 | phone r2           | desktop r1         | desktop r2         | phone 150 (r1)   |
| ----------------------------------------------------------------------------------- | ------------------------ | ------------------ | ------------------ | ------------------ | ---------------- |
| **sampled JS total**                                                                | **3.32**                 | **3.81**           | **3.67**           | **3.30**           | **2.14**         |
| render: bumpkin Containers (`Container#renderWebGL`, incl. their sprites and texts) | 0.89 (27%)               | 0.94 (25%)         | 0.93 (25%)         | 0.91 (28%)         | 0.36 (17%)       |
| Arcade physics `World.update` (body sync, RTree rebuild)                            | 0.55 (17%)               | 0.55 (15%)         | 0.62 (17%)         | 0.57 (17%)         | 0.74 (35%)       |
| Arcade `World.postUpdate`                                                           | 0.09                     | 0.13               | 0.10               | 0.08               | 0.05             |
| `BaseScene.update` (all world passes)                                               | 0.44 (13%)               | 0.55 (15%)         | -                  | -                  | 0.14 (6%)        |
| of which `renderPlayers` (lerp, `setDepth`, overlap per player)                     | 0.23                     | 0.28               | 0.30               | 0.21               | 0.08             |
| of which `updateUsernames` / `updateFactions` / `updateClothing`                    | 0.08 / 0.03 / 0.03       | 0.07 / 0.02 / 0.08 | 0.05 / 0.04 / 0.03 | 0.07 / 0.03 / 0.04 | below the top 60 |
| `syncPlayers`, `updatePets`, `syncPlaceables`                                       | below the top 60         | below the top 60   | 0.05 / - / -       | 0.05 / - / -       | below the top 60 |
| pipeline flush (the GL calls)                                                       | 0.24                     | 0.28               | 0.14               | 0.16               | 0.10             |
| UpdateList (sprite animations, particle emitters)                                   | 0.17                     | 0.21               | 0.19               | 0.18               | 0.05             |
| tilemap layers (79 layers culled per frame, 23 drawn)                               | 0.16                     | 0.22               | 0.31               | 0.25               | 0.18             |
| name `Text` render                                                                  | 0.16                     | 0.17               | 0.12               | 0.13               | 0.04             |
| `DisplayList.depthSort`                                                             | below the top 60 (<0.03) | below the top 60   | 0.07 (2%)          | 0.08 (2%)          | 0.03             |
| GC                                                                                  | 0.03                     | 0.04               | 0.05               | 0.04               | 0.03             |
| synthetic room tick (the rig's room stand-in, not game code)                        | 0.36 (11%)               | 0.45 (12%)         | 0.42               | 0.35               | 0.12             |

The synthetic room stands in for room decoding, which this baseline does not
measure. Walk profiles match rest within a few percent.

**Allocation (sampling heap profile, 600 cluster, rest):** 84 MB/s on phone and
78 MB/s on desktop. About 95% of it comes from Phaser and about 5% (4.1 MB/s)
from app code. The biggest allocators are `MultiPipeline.batchSprite` (22%), the
Arcade RTree build (`compareMinY` 12%, `compareMinX` 10%, `_build` 8%),
`batchTexture` (7%), `pushBatch` (7%), Text render (6%) and the `renderPlayers`
per-player callback (3.5%, 3 MB/s). GC time stays small, about 0.03-0.05 ms per
frame on this machine.

### Crisp text evidence

The screenshots are in `$HOME/phaser-perf/shots/baseline-*` (outside the repo).
Each config has a full frame, a 220x120 CSS px crop around the local player, and
that crop at 4x nearest-neighbour:

- `baseline-phone-375-dpr3-*` (375x812, DPR 3)
- `baseline-desktop-1440-dpr1-*`, `-dpr1.25-*`, `-dpr1.5-*` and `-dpr2-*` (1440x900)

What every screenshot shows:

- The canvas backing store equals its CSS size at DPR 1, 1.25, 1.5, 2 and 3. The
  game never renders at device resolution.
- Camera zoom is 3 on phone and 4 on desktop, and `camera.roundPixels` is `false`.
- Names are `Text` objects with `fontSize: "4px"`, `fontFamily: "monospace"` and
  `resolution: 4`.
- In the crops the names are antialiased system monospace at about 5 art pixels
  tall, smeared and partly unreadable where they overlap. Sprites stay hard-edged.

## Client bottlenecks, re-ranked from the data

1. **Draw calls and batching on phones (items 18, 12, 13).**
   - The phone profile runs Phaser's single-texture mobile pipeline: 2,187 draw
     calls and 2,187 texture binds per frame at 600, about 3.6 per player. Draw
     calls grow linearly with players: 287 at 50, 632 at 150, 1,145 at 300.
   - Desktop batches 16 textures per call: 102 draw calls but 1,591 binds.
   - Bumpkin rendering is the largest single CPU cost: 25-28% of sampled JS,
     plus 0.25 ms per frame of flushes.
   - Shared atlas pages for bodies and names attack both.
   - _Inferred:_ on a real mobile GPU and driver, 2,000+ draws per frame is the
     likeliest thing to miss the 60 fps budget. This rig's GPU is a desktop M5
     and cannot show it.
2. **Arcade physics on remote players (item 11).**
   - `World.update` costs 0.55-0.8 ms per frame on the M5: 15-17% of JS at 600
     and 35% at 150.
   - Its RTree rebuild is the second-largest allocator after `batchSprite`.
   - Removing bodies from remote players and name tags removes the cost and the
     garbage together.
   - SPEC lists this as one of several per-player items. The data puts it at #2.
3. **No culling (items 12, 13).**
   - Spread at 600 has 60 players in view and still issues 2,161 draw calls
     (cluster: 2,187). It costs about 87% of the cluster's busy time.
   - Every off-screen player is animated, batched and drawn.
   - At `--cpu 4` the 600 cluster is already saturated: 97.6% busy, 16 ms of
     script per frame, p99 33 ms, 20 frames over budget in 20 s at rest.
   - _Inferred:_ a mid-range phone CPU is at least 4x slower than this host, so
     600 in the Plaza drops frames today before any GPU limit.
4. **Texture memory, join and scene re-entry (items 16, 17, 19, 20).**
   - Phone already estimates 320 MB of GPU memory at 120 outfits, over the
     proposed 150 MB budget.
   - Phaser texture memory grows by about 100 MB from 60 to 120 outfits. That
     step also adds 300 name texts and 56 pet sheets, so it caps the per-outfit
     cost at about 1.66 MB. That matches SPEC's estimate of about 1.4 MB.
     _Inferred:_ 600 distinct outfits would need roughly 0.9-1 GB.
   - Join at 600 from a warm local cache: about 2 s to a running scene, 5.2 s
     until every sheet shows on phone and 2.9 s on desktop. At `--cpu 4` it is
     11.8 s, against the proposed 3 s budget. Cold network joins take minutes.
   - Coming back to a 600-player Plaza causes a ~600 ms frame and 2,487 texture
     uploads (37 MB), while the longest JS task is only about 90 ms.
   - _Inferred:_ the stall is GPU-side texture creation, from rebuilding every
     player, name text and sheet on re-entry. SPEC does not mention this cost.
5. **Crisp rendering (items 4-7).**
   - Confirmed as described: CSS-sized backing store at every DPR tested, 4 px
     monospace names.
   - Name text is cheap to draw today (0.12-0.18 ms per frame, 601 Text objects,
     7.5 MB of canvases), but each name is its own texture, which feeds bottleneck 1.
   - _Inferred risk:_ desktop has about 150 MB more GL texture memory than phone
     for the same scene (415 vs 293 MB), not counted in Phaser's texture manager.
     It looks like canvas-sized render targets, which grow with canvas area.
     Moving to a DPR-sized buffer (4x the pixels at DPR 2) needs this checked
     before it ships.
6. **Per-frame polling passes (items 8, 9).**
   - At 600 the whole `BaseScene.update` costs 0.4-0.55 ms per frame (13-15% of JS).
   - Of that, `renderPlayers` is 0.2-0.3 ms. `updateUsernames`, `updateFactions`,
     `updateClothing` and `syncPlayers` add under 0.2 ms together. App code
     allocates only about 4 MB/s.
   - These passes are worth fixing for correctness and for players in other
     scenes, but their frame-time payoff is smaller than SPEC section 2.4 implies.
7. **Depth sorting.**
   - `DisplayList.depthSort` is about 2% of JS (0.07 ms per frame at 600).
   - "`setDepth` only when y changes" (item 9) is a minor win.

## Where the measurements contradict SPEC.md

- **2.4 (update loop):**
  - SPEC presents the per-frame passes and `setDepth`'s full sort as the main
    per-player cost. Measured, the world passes are about 13-15% and the depth
    sort about 2% of JS at 600.
  - Rendering (bumpkin containers plus flushes, about 35%) and Arcade physics
    (about 17-20%) dominate.
  - `Object.keys` in `syncPlayers` does not show up as an allocation site: Phaser
    makes about 95% of the allocations.
- **2.3 / 2.4 (physics):**
  - SPEC mentions the physics tree rebuild in passing. Measured, it is the
    largest non-render CPU cost and the second-largest allocator, so item 11
    should move up.
- **Not in SPEC:**
  - Re-entering a full Plaza costs a ~600 ms frame with 2,487 texture uploads.
  - The phone profile's 2,187 draw calls per frame come from the mobile
    single-texture pipeline. SPEC notes "players do not batch" but not how much
    worse it is on phones: 21x the desktop draw calls at 600.
- **2.3 (memory):**
  - SPEC's "about 1.4 MB per outfit, not measured" is roughly confirmed: at most
    about 1.66 MB per outfit including that step's name texts and pets.
- **Agrees with SPEC:**
  - No culling: spread costs nearly the same as cluster.
  - The frame rate is not capped below the display rate (60 fps under vsync).
  - The canvas is CSS-sized at every DPR.

## Not covered

- No run with 600 distinct outfits: filling the sheet cache for 1,200 sheets took
  too long for this pass. The texture and join numbers above are for 120 outfits.
- Real phones and real mobile GPUs were not tested. `--cpu 4` throttles the CPU
  only.
- Room decoding was not measured (the synthetic room replaces it).
- Chat bubbles were not tested (`--chat 0`).
- The switch out leg waits only for the Beach scene to start and its loader to
  go idle.
