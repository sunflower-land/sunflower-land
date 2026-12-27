# World (Plaza) perf rig

Measures a world scene of a **production art-mode build** with a synthetic
crowd of N players, headless Chromium on the real GPU, one browser at a time.
It reuses the farm rig in `docs/phaser-farm-migration/scripts/perf/` (device
profiles, Chromium lookup, `rig-page.js` instrumentation, stats, `compare`,
`serve.js`); read that README first.

```sh
WT=$(git rev-parse --show-toplevel)
R="$HOME/phaser-perf"
WORLD=docs/plaza-performance/scripts
```

## Synthetic crowd (`?crowd=N`)

Art-mode builds only (no `VITE_API_URL`). With `crowd` in the **real** query
string (before the `#`), the world swaps its room for a local stand-in that
holds N fake players and drives the same scene code path as received room
state: players, pets, chat messages. Code: `src/features/world/dev/`. A build
that talks to the API never creates it, whatever the URL says.

| Param        | Default      | Meaning                                                                 |
| ------------ | ------------ | ----------------------------------------------------------------------- |
| `crowd`      | (off)        | number of players, 1 to 2000                                            |
| `unique`     | 1            | share of distinct outfits (0.1 = 10 players per outfit)                 |
| `moving`     | 0            | share of players walking (50 px/s, position change every 100 ms)        |
| `aura`       | 0            | share of outfits with an aura                                           |
| `pets`       | 0            | share of players with an NFT pet following                              |
| `factions`   | 0.25         | share with a faction (coloured name)                                    |
| `chat`       | 0            | chat messages per second across the crowd                               |
| `layout`     | spread       | `spread` over the map, or `cluster` round the spawn (Plaza: the statue) |
| `seed`       | 1            | same seed, same crowd                                                   |
| `crowdScene` | joined scene | scene the crowd stands in                                               |

The crowd is added once the scene runs, sized to that scene's map. Outfits are
built from real wearables, so the animation service returns real sheets.

Example (dev server or build):
`http://localhost:4173/?fixture=new&patch=<b64 {"bumpkin":{"experience":1000000}}>&crowd=300&moving=0.5&layout=cluster#/world/plaza`.
The `patch` lifts the Bumpkin's level past every scene's level gate; any
preview param also skips the boot modals.

Also in art-mode builds: `window.__worldGame` (the world's `Phaser.Game`),
`window.__worldScene` (the running world scene) and `window.__worldCrowd`
(the synthetic room: `crowd`, `crowdSize`, `spawnedAt`, `options`).

## Build, serve, run

```sh
# build (about 3 minutes), from $WT
VITE_API_URL= NODE_OPTIONS=--max-old-space-size=12288 \
  npx vite build --sourcemap --outDir "$R/dist-world" --emptyOutDir

# serve on localhost (not 127.0.0.1: the animation service's CORS list has
# http://localhost:4173). Leave running.
node docs/phaser-farm-migration/scripts/perf/serve.js "$R/dist-world" 4173

# tools outside the repo (once)
(mkdir -p "$R/node" && cd "$R/node" && npm init -y && npm i playwright-core@1.59 source-map@0.7.4)

# one run
NODE_PATH="$R/node/node_modules" node $WORLD/world-rig.js \
  --profile phone --crowd 300 --layout cluster --runs 3 \
  --out "$R/runs/world-phone-300-cluster.json"

# diff two run files (same table as the farm rig)
node $WORLD/world-rig.js compare a.json b.json
```

Flags: `--profile phone|desktop|desktop1x|tablet` (farm rig profiles),
`--crowd`, `--layout`, `--moving` (0.5), `--unique` (1), `--aura` (0.1),
`--pets` (0.2), `--chat` (0), `--seed` (1), `--scene` (plaza),
`--switch-to` (beach), `--scenarios rest,walk,switch`, `--duration` (20 s),
`--runs`, `--out`, `--baseline <file>` (prints the diff after the run),
`--label` (shown as `probe` in compare), `--screenshot`, `--cpu <rate>`
(CDP CPU throttle), `--join-timeout` (120 s), `--sheets cache|network`,
`--sheet-cache <dir>` (`$R/sheet-cache`), `--sheet-concurrency` (4),
`--url` (`http://localhost:4173/`),
`--user-zoom min|<0.5..1>` (the player's zoom, set through the scene's
`setUserZoom` right after the join and clamped to the scene's range; `min`
zooms out as far as the scene allows; the settle wait then covers anything
the wider view loads). Each scenario's `players` also records `fullDetail`,
`namesDrawn`, `userZoom` and `cameraZoom`.
`--profile-scenarios rest,walk` adds an attribution pass after the timed
scenarios: a CPU profile and a sampling heap profile over each named scenario,
mapped to source functions (`cpu-profile.js`, the farm rig's source-map
mapper). Results land in `attribution.<scenario>` (`cpu.self`, `cpu.total`,
`cpu.byBucketMsPerSec`, `allocation.sites`); frame times in that pass are
slowed by the profilers and not reported. `--cpuprofile-dir <dir>` also saves
the raw `.cpuprofile` files for Chrome DevTools.

Each run prints a headline (join times, GPU/texture totals, per-scenario
frame stats) and the JSON keeps everything plus a `summary` of every numeric
metric across runs.

## Sprite sheets: the cache

Joining a crowd of N distinct outfits asks the animation service for 2N sheets
in one burst. Past a few dozen at once most requests fail, the players stay
silhouettes, and a run measures the failures. So by default the rig serves
Bumpkin and pet sheets from a disk cache (`sheet-cache.js`): each sheet is
fetched once, four at a time with back-off, then served locally.

- The first run with new outfits fills the cache and its join is slow (the
  service builds each uncached sheet). Run once to warm it, then measure.
- With a warm cache, join times exclude network time. Quote them as such.
- `--sheets network` measures the real network path, failures included
  (`join.sheetFailures`).
- Larger `--crowd` with `--unique 1` means more distinct sheets to warm
  (600 players = 1,200 sheets).

## What one run does

1. **join**: navigate to the crowd URL and timestamp, from navigation start,
   `sceneMs` (scene running), `crowdSpawnedMs`, `allPlayersMs` (every player
   object exists), `sheets90pctMs` / `allSheetsMs` (players showing their real
   sheet), `loaderIdleAfterPlayersMs`. Then wait until textures, display list
   and loader have been unchanged for 4 s (capped at 30 s) plus 2 s.
2. **static**: players (expected, created, ready, visible, in camera view,
   pets), sheet requests (count, MB, first start, last end), canvas and
   context, live GL textures and MB, `estimatedGpuMb` (textures + drawing
   buffer + renderbuffers + buffers, as requested by the page), Phaser texture
   keys and MB, global animations, display list walk by type, text objects,
   interactive objects, update list size, JS heap.
3. **scenarios** (`--duration` each):
   - `rest`: no input.
   - `walk`: hold arrow keys right, down, left, up, a quarter of the window
     each. `action.playerTravelWorldPx` proves the player moved.
   - `switch`: `--scene` to `--switch-to` and back, each leg timed until the
     scene runs and (coming back) every crowd sheet is showing; the window is
     padded to `--duration`.

   Per scenario: frame time mean / p50 / p95 / p99 / max, fps, frames over
   16.7 / 33 / 50 ms (`dropped60` = over 16.7), GL draw calls / vertices /
   texture binds per frame, texture uploads, JS heap sawtooth (`allocMbPerSec`,
   `allocKbPerFrame`, collections), main-thread busy % and ms per frame,
   process CPU %, long tasks, top-level display list size, player counts.

## Reading results

Same caveats as the farm rig: headless Chrome here is vsync-capped at 60 Hz,
so frame times saturate at 16.67 ms and a cheaper frame shows as lower busy %
or script ms per frame, not higher fps; add `--cpu 4` to make frames drop.
Count metrics (draw calls, textures, display list, sheets) repeat closely;
timing metrics need back-to-back runs. The GPU is the host machine's, not a
phone's.

## Files

- `world-rig.js`: driver and `compare`.
- `world-page.js`: page init script (points the farm rig's hooks at the world,
  mutes audio, player / sheet counters, join watcher).
- `sheet-cache.js`: sprite-sheet disk cache.
- `cpu-profile.js`: CPU profile attribution for `--profile-scenarios`.
- `world-memory.js`: memory-growth check. Joins the Plaza with the crowd,
  switches Plaza/Beach 6 times, leaves the world, and records heap (after
  forced GC), GL textures, Phaser textures, animations and listeners at each
  checkpoint. `PORT=4173 PROFILE=phone CROWD=600 OUT=x.json node world-memory.js`.
  Results for both builds are in `../AFTER.md`.
- App side: `src/features/world/dev/` (`syntheticCrowd.ts` pure crowd logic
  with tests, `fakeRoom.ts` room stand-in, `worldDevHooks.ts`), hooked from
  `mmoMachine.ts` and `Phaser.tsx`.
