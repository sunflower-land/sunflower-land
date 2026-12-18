# Plaza client: results and handover

Written 2026-12-14. Covers the client half of the Plaza performance work in
[SPEC.md](SPEC.md). The server half lives in the private API repo.

Related docs in this folder:

- [BASELINE.md](BASELINE.md): numbers on the unmodified world code.
- [AFTER.md](AFTER.md): full before/after tables, memory-growth check,
  attribution, and where the data contradicted earlier reports.
- [MOVEMENT_CHANNEL.md](MOVEMENT_CHANNEL.md): the compact movement channel
  (client side) and its browser measurements.
- [scripts/README.md](scripts/README.md): the world perf rig.

Every number below says where it came from. **Measured** means a rig or probe
run. **Inferred** means reasoning from measurements, not a measurement.

## 1. Headline

Environment for every number in this section: production art-mode builds on
`localhost`, headless Chrome for Testing, ANGLE Metal, Apple M5, macOS, vsync
60 Hz, synthetic crowd (moving 0.5, unique 0.2, aura 0.1, pets 0.2, seed 1),
warm local sheet cache. Source: [AFTER.md](AFTER.md).

| metric (measured)                                       | before  | after   |
| ------------------------------------------------------- | ------- | ------- |
| phone 600 cluster, `--cpu 4`, rest: main-thread busy %  | 97.6    | 29.8    |
| same: script ms/frame                                   | 16.04   | 4.63    |
| same: frames over 16.7 ms in 20 s (rest / walk)         | 20 / 7  | 0 / 0   |
| desktop 600 cluster, `--cpu 4`, rest: busy %            | 88.6    | 35.6    |
| phone 600 cluster: draw calls per frame                 | 2,187   | 91      |
| phone 600 cluster: texture binds per frame              | 2,187   | 642     |
| phone 600 cluster: allocation at rest (MB/s)            | 78.9    | 30.6    |
| phone 600 cluster: estimated GPU MB (final tree)        | 320     | 231     |
| phone 600 cluster: Phaser texture MB (final tree)       | 264     | 137     |
| phone 600, `--cpu 4`: join to all sheets showing        | 11.8 s  | 6.0 s   |
| switch back into a 600-player Plaza: worst frame        | 600 ms  | 117 ms  |
| canvas backing (phone DPR 3 / desktop DPR 2)            | CSS px  | 2x CSS  |
| per-client download at 600, movement channel on (below) | 44 kB/s | 26 kB/s |

Names and art are crisp at DPR 1, 1.25, 1.5, 2 and 3 (screenshots in section
4). The last row is from a different setup: an art-mode build in a browser
joined to a local game server with 600 bots, flag on (MOVEMENT_CHANNEL.md and
the private server results).

**Read before quoting timings.** At 1x CPU every config holds 60 fps in both
builds, and the 1x busy % is unreliable at light load on this Mac (several
1x rows got "worse" while the throttled runs of the same config got much
better; AFTER.md explains). The `--cpu 4` rows are the timing result. Counts
(draw calls, binds, textures, allocation) are reliable at any load. No real
phone or mobile GPU was measured.

**Final tree re-measured (AFTER.md, "Final tree and zoom").** The matrix
build predates three correctness fixes made after review (section 6, last
three rows of the item table) and player zoom. The final tree was re-run
interleaved with the matrix build (`--cpu 4`, 600 cluster, phone rest and
walk, desktop rest, 2 clean runs each). _Measured:_ timings do not change
beyond run-to-run spread (phone rest busy 32.9% matrix build vs 30.3% final,
0 frames over 16.7 ms), so the timing rows above stand. Counts do change: the
final tree requests 189 Bumpkin sheets, not 132, and holds 137 MB of Phaser
texture, not 109 (est. GPU 231 MB on phone). The extra 57 are 19 Bumpkins'
base, wave and dig sheets. _Inferred:_ these are the Plaza NPCs, which the
fix for outfits requested during scene creation now loads; the matrix build
never loaded them. Against the baseline that is still 287 → 189 requests
(-34%), 264 → 137 MB (-48%) and 320 → 231 est. GPU MB (-28%).
Zooming out to the minimum keeps 0 frames over 16.7 ms at `--cpu 4` (busy
+12% phone, +14% desktop in the cluster, mostly tilemap).

## 2. What changed, by SPEC item

| item                               | status                     | what was done                                                                                                                                                                                                                                                                                                      | key measurement                                                          |
| ---------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| 1 synthetic crowd                  | done                       | `?crowd=N` (real query string, art-mode builds only) swaps the room for a local fake room (`world/dev/`). Real wearables, movers, auras, pets, cluster/spread, seed. Exposes `__worldGame`/`__worldScene`/`__worldCrowd` in art mode only.                                                                         | 300 and 600 players render with real sheets                              |
| 2 world perf rig                   | done                       | `scripts/world-rig.js` reuses the farm rig: rest, walk, switch scenarios; phone/desktop; `--cpu`; attribution pass; disk sheet cache; `compare`. Plus `world-memory.js`.                                                                                                                                           | -                                                                        |
| 3 baseline                         | done                       | BASELINE.md, 10 configs                                                                                                                                                                                                                                                                                            | -                                                                        |
| 4 shared engine config             | done                       | `farmEngine/core/gameConfig.ts` (crisp config, debounced resize, NEAREST hook) and `trueScroll.ts` (keepTrueScroll, follow-aware path). Farm path is byte-for-byte the old code.                                                                                                                                   | farm rig `--verify` passes on phone and desktop                          |
| 5 world on it                      | done                       | DPR-sized canvas, `zoom = renderScale × worldScale`, worldScale 3 under 500 CSS px else 4, re-picked on resize, real resize handler, NEAREST on every texture, `arcade.debug` off, night shader in CSS px. Giveaway and portal example moved too.                                                                  | phone draw calls at 300: 1,145 → 114 (phase 1 alone)                     |
| 6 crisp names                      | done                       | Names use the farm's pixel-text path in the player's UI font, 24 px (worldScale 4) / 20 px (worldScale 3), resolution = DPR with NEAREST. No physics body on name tags.                                                                                                                                            | DPR × scale resolution measured +56 MB GL at 300; DPR costs 5 MB         |
| 7 labels and bubbles               | partly                     | NPC labels, reaction counters and chat bubbles stay `BitmapText` (sharp at integer zoom with NEAREST). Only the non-ASCII bubble fallback and the RaceScene cue label changed resolution. Farm label components not ported (different art).                                                                        | -                                                                        |
| 8 event-driven roster              | done                       | `lib/sceneRoster.ts`: onAdd/onRemove/onChange, this scene only, drained once a frame. Pets and Plaza buds have their own rosters. Community-game scenes keep the old polling.                                                                                                                                      | update list 2,459 → 1,817 at 600                                         |
| 9 one pass, visible only           | done                       | One loop moves every roster player; only players in view + 32 px animate, set facing and depth-sort; `setDepth` only when `floor(y)` changes.                                                                                                                                                                      | -                                                                        |
| 10 time-based interpolation        | done                       | `lib/snapshotInterpolation.ts`: 150 ms in the past (1.5 × frame interval with the channel, never below 150 ms), hold point after a pause, decaying glide back after scene-driven moves.                                                                                                                            | drawn step p99 0.91 px, 0 steps over 2 px at 300 visible                 |
| 11 no remote physics               | done                       | Remote players have no Arcade body. Club-house hidden areas use a pure box test on position change (same footprint as the old body).                                                                                                                                                                               | 0 remote bodies; Arcade preUpdate gone from the profile                  |
| 12 culling                         | done                       | Culled in the roster loop (the farm culler skips containers). Off-screen players hidden, sprite anims paused, aura particles paused.                                                                                                                                                                               | 119 of 600 visible after the switch back                                 |
| 13 crowd LOD                       | done, needs sign-off       | `lib/crowdDetail.ts`: full detail (aura, pet, reactions) for the nearest N with hovered/tapped/interacting priority; names for at most M, thinned so they do not overlap; everyone else body only, name on hover or 3 s after a tap.                                                                               | phone texts drawn 584 → 4, aura emitters 117 → 3                         |
| 14 input                           | done                       | One scene-level pointer test (same 16×16 box, same menu / selection-list behaviour) plus a hover handler for cursor and name. Community-game players keep their hit areas.                                                                                                                                         | interactive objects 768 → 168                                            |
| 15 frame pacing                    | done, needs sign-off       | Farm frame pacer on the world: 60 fps cap, 30 then 15 fps when nothing in view moves, 10 fps unfocused, paused when hidden. `fps.target` removed.                                                                                                                                                                  | crowd still: 17.8 steps/s; moving: 60                                    |
| 16 outfit load queue               | done                       | `lib/outfitSheets.ts` on pure `lib/outfitLedger.ts`: one queue per game, nearest to the camera first, 4 (phone) / 6 (desktop) at once, retries 2. Local player, NPCs and minigame Bumpkins skip the queue.                                                                                                         | Bumpkin sheet requests at 600: 287 → 189 (final tree)                    |
| 17 smaller sheets                  | done                       | First sheet is idle+walking (17 frames). Wave+jump and dig+drilling load on first use (local player and NPCs load them right after the base sheet). The animation service already serves any combination; it is unchanged. Tight frame cropping not done.                                                          | first sheet ~418 kB decoded, was ~958 kB                                 |
| 18 shared atlas pages              | **not built**              | Design note in section 7.                                                                                                                                                                                                                                                                                          | -                                                                        |
| 19 release and cap                 | done, needs sign-off       | Reference counts per outfit; freed (textures and animations) 30 s after the last wearer, sooner under cap pressure. Cap 200 outfits (phone) / 400 (desktop), nearest first, re-picked at 1 Hz with 160 px stickiness. Over the cap: one of 6 generic starter looks by farm id, swapped without a silhouette flash. | 600 outfits, phone: 400 in the generic look; 14 sheet requests/min churn |
| 20 leaks                           | done                       | Reaction `Group` → array; `createAnimOnce` (0 duplicate-key warnings at 600); scene listeners removed on shutdown; Plaza `actions.onAdd` removed.                                                                                                                                                                  | heap/listeners back to farm level after leaving, both builds             |
| 21 React                           | done                       | `World.tsx` off `useActor`, module-scope selectors, `onStop` in an effect; `Phaser.tsx` bridges state with `subscribeSelector`; `WorldHud.tsx` narrow selectors (Inventory still gets the whole state via a small wrapper).                                                                                        | not measured                                                             |
| §5 compact positions               | done, behind `PLAZA_SCALE` | Join option `protocol: 2`; binary per-scene frames (6 B per mover); pets derived on the client from owner moves; whole-pixel sends. Old servers simply send no frames.                                                                                                                                             | browser at 600 bots: 25.7 kB/s down, step p99 0.99 px                    |
| §5 identity / reconnect / capacity | not built                  | Outfit is still the 16-field clothing object; the client still rejoins fresh after a drop; `MAX_PLAYERS` is still 125.                                                                                                                                                                                             | -                                                                        |

## 3. Decisions made on Adam's behalf (please review)

Nothing here was confirmed with Adam. Each is a constant that can be changed
in one place.

**Budgets.** SPEC's proposed budgets were never confirmed. Measured against
them (rig, not real phones): phone 600 at `--cpu 4` holds 60 fps with p99
16.8 ms; join to all sheets 6.0 s at `--cpu 4` and 3.0 s at 1x on phone
(target "under 3 s", warm cache); estimated GPU 203 MB phone / 444 MB desktop
at 120 outfits (targets 150 / 300 MB, but these include the larger drawing
buffer and every non-player texture, not just player textures); download
26 kB/s at 600 with 74% of bots walking (target 20 kB/s; _inferred_ about
18 kB/s at the spec's 50% movers).

**Rendering and text** (`lib/worldScale.ts`, `lib/worldText.ts`):

- worldScale 3 under 500 CSS px, else 4, re-picked on resize (a phone turned
  to landscape now gets the desktop framing).
- DPR capped at 2 on coarse pointers (the farm's rule); a DPR-3 phone is
  upscaled 1.5x by the compositor.
- Name size 24 px at worldScale 4, 20 px at 3; slightly smaller and much
  sharper than before. Resolution = DPR, not DPR × scale (measured memory
  cost, above).
- The whole rendering change ships **without a flag**: the DPR canvas, zoom
  getter and scene maths move together, so a clean fallback is not cheap.

**Crowd LOD** (`lib/crowdDetail.ts` `CROWD_BUDGETS`, constants at the top of
`scenes/BaseScene.ts`):

|                                    | phone | desktop |
| ---------------------------------- | ----- | ------- |
| full detail (aura, pet, reactions) | 16    | 40      |
| names shown (after de-overlap)     | 12    | 30      |
| distinct outfits loaded            | 200   | 400     |
| sheet loads at once                | 4     | 6       |

- "Phone" = coarse pointer or CSS width under 500, read once at game start.
- Detail and names re-picked at 4 Hz; outfits at 1 Hz with 160 px
  stickiness (chosen by measurement: churn 867 → 14 requests/min).
- Names are only thinned when more players are in view than the name
  budget; below it everyone keeps their name (changed 2026-12-15: on the
  live Plaza, thinning 16 players in view changed a name about 290 times a
  minute). When thinning, a showing name stays until a nearer showing name
  covers it, and a hidden one needs a 4×2 world-px gap to come back; tapped
  names show 3 s.
- Body-only players show no reactions; chat bubbles still show for everyone
  in view (the spec's full-detail list does not include chat).
- Followed players can't get priority: the client does not hold the follow
  list. Priority goes to hovered, tapped, interaction-menu and
  micro-interaction players.
- Generic look: 6 starter outfits picked by farm id (one look made the crowd
  look cloned).
- No player setting for crowd density.
- Crowd LOD ships without a flag (no protocol change; a fallback means keeping
  the whole old per-player path).

**Frame pacing** (`lib/worldFramePacer.ts`):

- **60 fps cap.** Before, the world ran at display refresh. SPEC's desktop
  target was "display refresh rate", so 120/144 Hz screens now get 60. This
  is the farm's behaviour; change the cap if Adam wants high refresh.
- 30 fps when nothing in view moves and there is no input, 15 after 5 s;
  10 fps unfocused; paused when hidden. No modal floor and no power profiles.

**Motion and loading:**

- Interpolation delay 300 ms (3 update intervals; with the channel, 3 frame
  intervals, never under 300 ms), and positions are re-timed to the
  walker's own rhythm before they are drawn. Changed 2026-12-15 from 150 ms
  after measuring the live Plaza: the room relays on a 100 ms grid and a
  60 fps client sends every 117 ms, so arrival gaps were p50 100 / p95 201 /
  p99 224 ms and other walkers froze for a few frames about 70 times per
  minute of walking. After: about 7 (players really pausing), and drawn
  speed p25-p75 went from 33-58 px/s to 44-52 px/s.
- Outfit grace 30 s (a quick Beach round trip reuses the Plaza's sheets).
- Load priority: distance to the camera centre. Cap and detail priority:
  distance to the local player.

**Movement channel** (client, behind `PLAZA_SCALE`):

- 10 Hz frames by default (5 Hz is a server setting; it measured half the
  bandwidth but draws others 300 ms in the past).
- Pets are derived on the client with the same follow rule the server used.

**Behaviour changes noticed and left in:**

- Crowd players no longer block clicks to interactive objects under them
  (a click on a player standing on a shop now reaches both).
- A name sits at its owner's depth, so it can be drawn behind a neighbouring
  Bumpkin.

## 4. Screenshots

All under `$HOME/phaser-perf/shots/` (outside the repo). The PR template
needs Desktop and Mobile before/after for each UI PR; these cover it.

| what                                                          | before                                          | after                                                                                                    |
| ------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| crisp text, phone 375×812 DPR 3                               | `before-phone-375-dpr3-{full,crop,crop-x4}.png` | `after-phone-375-dpr3-*.png`                                                                             |
| crisp text, desktop 1440×900 at DPR 1 / 1.25 / 1.5 / 2        | `before-desktop-1440-dpr{1,1.25,1.5,2}-*.png`   | `after-desktop-1440-dpr*-*.png`                                                                          |
| rig frame, 600 cluster                                        | `baseline-run-{phone,desktop}-600-cluster.png`  | `after-run-{phone,desktop}-600-cluster.png`                                                              |
| crowd LOD at 600 (cluster, spread; rest, click, after switch) | `phase2a-crowd600-{rest,back}.png`              | `phase2b-{phone,desktop}-{cluster,spread}-crowd600-{rest,click,back}.png`                                |
| movement channel in a real room                               | -                                               | `protocol-desktop-300.png`, `protocol-phone-600.png`, `protocol-desktop-300-legacybots.png` (mixed room) |
| resize to a narrow window                                     | -                                               | `phase1-resize-narrow.png`                                                                               |
| farm unchanged after item 4                                   | -                                               | `phase1-farm-verify-{phone,desktop}.png`                                                                 |

The `phase1-*` shots are the rendering change alone. The phone `phase2b-*`
shots include a Streamer Hat reward modal (the crowd has Streamer Hats near
spawn); retake with Escape pressed before using them in a PR.

## 5. How to test

From the worktree (`WT`), with `$HOME/phaser-perf/node` holding
playwright-core and source-map (see scripts/README.md):

```sh
# Unit tests (pure logic only, by convention)
VITE_NETWORK=amoy npx jest src/features/world src/features/farmEngine src/features/giveaway src/features/portal
npx tsc --noEmit -p .

# Art-mode production build + static server
VITE_API_URL= NODE_OPTIONS=--max-old-space-size=12288 npx vite build --sourcemap --outDir $HOME/phaser-perf/dist-world-final --emptyOutDir
node docs/phaser-farm-migration/scripts/perf/serve.js $HOME/phaser-perf/dist-world-final 4180
```

Manual check (crowd of 600, all scenes unlocked by the patch):
`http://localhost:4180/?fixture=new&patch=eyJidW1wa2luIjp7ImV4cGVyaWVuY2UiOjEwMDAwMDB9fQ&crowd=600&moving=0.5&unique=1&aura=0.1&pets=0.2&layout=cluster#/world/plaza`

What to look at: names crisp at any browser zoom; walking crowd smooth; hover
a player (hand cursor, name shows); click a lone player (menu) and a stack
(selection list); walk to the Beach and back (no long freeze, players come
back); dig on the Beach; wave; resize the window across 500 px.

Rig re-run against the baseline (one config):

```sh
NODE_PATH=$HOME/phaser-perf/node/node_modules node docs/plaza-performance/scripts/world-rig.js \
  --url http://localhost:4180/ --profile phone --crowd 600 --layout cluster \
  --moving 0.5 --unique 0.2 --aura 0.1 --pets 0.2 --chat 0 --seed 1 \
  --duration 20 --runs 1 --cpu 4 --scenarios rest,walk,switch \
  --out $HOME/phaser-perf/runs/final-phone-600-cpu4.json \
  --baseline $HOME/phaser-perf/runs/world-baseline-phone-600-cluster-cpu4.json
```

Movement channel against a local game server (private repo; start it with
the flag on, then point an art-mode build at it via `VITE_ROOM_URL`, which
the `.env` already sets to `ws://localhost:2567`):
`cd $HOME/phaser-perf && PORT=<port> BOTS=300 PROTOCOL=2 PROFILE=desktop NODE_PATH=$HOME/phaser-perf/node/node_modules node protocol-probe.js`.

Checks run on the final tree (2026-12-14, after all fixes): `tsc` clean;
jest 30 suites / 466 tests pass.

## 6. What remains

Ranked by expected value (inferred from the attribution in AFTER.md):

1. **Shared atlas pages (item 18).** Phone still binds 642 textures per frame
   at 600 because every outfit is its own texture. Design: after an outfit's
   idle+walk sheet loads, copy its 17 frames into a shared 2048×2048 page with
   1 px extrusion (about 36 outfits per page at 96×64 cells, ~10x more if
   frames are cropped to the Bumpkin's bounds); point the outfit's animations
   at the page frames; free cells with the existing reference counts. Lazy
   extra sheets stay standalone.
2. **Name Text objects.** 601 still exist at 600 while at most 12/30 show,
   and all are rebuilt on every Plaza visit (~600 of the 1,871 re-entry
   texture uploads). Create a name only when crowd detail first shows it.
3. **Re-entry frame (117 ms).** Spread player creation over a few frames.
4. **Real devices.** No real phone, mobile GPU, or Windows 125/150% screen
   was measured; all DPR checks are emulated.
5. **Not exercised in a browser:** club-house hidden areas, Love Island
   platforms and dilemma, chat bubbles at the new resolution, the night
   shader, the giveaway scenes and portal example, pets on the movement
   channel, and the local pet with the channel on (unit-tested only).
6. **Protocol follow-ups (both repos):** outfit as one token (smaller joins),
   client reconnect without rejoin, raising `MAX_PLAYERS` with the server cap
   behind the flag, interest management (only nearby movers).
7. **LOD gaps:** followed-player priority (needs the follow list on the
   client), crowd density setting, pet animations not paused when culled.
8. **Smaller items:** Design Showcase gardener sheets are not ledger-managed
   (bounded); a Settings font change after crossing 500 px restyles a name at
   its creation size; an extra sheet still loading when its outfit is freed
   could orphan a texture (not seen); small crowds join up to 1 s slower on
   a warm cache because of the load cap; the farm's `pixelText` still
   oversamples text by about PIXEL_SCALE² (left alone: no farm behaviour
   change).
9. `SPEC.md` does not pass `prettier --check` (table alignment, pre-existing).

## 7. How it ships

As one frontend PR, paired with one server PR. Everything except the compact
movement channel works against today's server. The channel is behind
`PLAZA_SCALE` and must be released together with the server change. The seven
named servers and the server picker stay as they are.
