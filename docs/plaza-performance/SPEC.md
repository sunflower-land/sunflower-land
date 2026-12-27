# Plaza performance and scale: findings and spec

Status: research complete, nothing implemented, nothing benchmarked. Written 2026-12-14.

This covers the MMO world scenes in `src/features/world/` (Plaza, Beach, Kingdom, and every other scene that extends `BaseScene`). The server half lives in the private API repo at `docs/plaza-scale/SERVER_FINDINGS.md`; this file only states what the client needs from the server. Server details live in the private repo.

## 1. Goals

1. **Crisp rendering.** Drop the "1 art pixel = 1 canvas pixel, then upscale" pipeline. Render at device resolution the way the Phaser farm does, so usernames and other text are sharp on every screen.
2. **One shared world.** Everyone on the same server, up to about 600 players connected to one room.
3. **Smooth.** Frame rate, movement of other players, joins and scene changes all stay smooth at that population.

### Proposed budgets (to confirm with Adam; none were given)

| Metric                                                             | Target                                                |
| ------------------------------------------------------------------ | ----------------------------------------------------- |
| Frame rate, mid-range phone, 600 in the Plaza, about 200 on screen | 60 fps, worst frame under 33 ms                       |
| Frame rate, desktop, same load                                     | display refresh rate                                  |
| Join a full room to first playable frame                           | under 3 s on the perf rig's phone profile             |
| GPU memory for player textures                                     | under 150 MB phone, under 300 MB desktop              |
| Downstream bandwidth per client at 600                             | under 20 kB/s average                                 |
| Remote player movement                                             | no visible snapping; consistent at 60, 120 and 144 Hz |

### The target: 600 in the Plaza at once

Confirmed by Adam on 2026-12-14: the target is 600 players in the Plaza scene together, not 600 spread across scenes.

What that implies:

- The Plaza map is 880×512 world px and a bumpkin is about 16×20, so 600 bumpkins cover roughly 40% of the map area.
- At today's zoom the view is about 480×270 world px, 29% of the map. Spread evenly that is about 175 bumpkins on screen; players cluster at the spawn and around NPCs, so plan for 200 to 300 on screen at the worst moments.
- Filtering by scene no longer reduces anything: every client genuinely needs most of the room. The wins have to come from cheaper players (4.3, 4.4) and compact movement data (5).
- Crowd level of detail and the nameplate cap (item 13) are central product decisions, not a fallback.
- Every client will meet close to 600 outfits in one session, so shared atlas pages, smaller sheets and a hard cap on loaded outfits (items 17 to 19) are required, not optional.
- Readability is its own problem at this density: overlapping bodies and names. Item 13 has to solve for legibility as well as frame time.

## 2. How it works today

File references are to this repo at the commit this doc was written on.

### 2.1 Rendering

- The world has its own `Phaser.Game`, separate from the farm engine (`src/features/world/Phaser.tsx:141-178`).
- Config: `type: AUTO`, `pixelArt: true`, `autoRound: true`, `width/height: window.innerWidth/innerHeight`, no `scale` block, no device-pixel-ratio handling, no resize handler.
- Camera zoom is fixed at boot: `zoom = window.innerWidth < 500 ? 3 : 4` (`scenes/BaseScene.ts:250`), with hard-coded `* 4` in the camera centring (`:1561-1564`).
- So one texel becomes 3 or 4 canvas pixels, and the browser then upscales the canvas by the device pixel ratio with nearest sampling. At fractional ratios rows and columns are duplicated unevenly.
- `fps: { target: 30 }` does not cap the frame rate. In the installed Phaser (3.90.0) only `fps.limit` caps. The world runs at display refresh.
- `arcade: { debug: true }` is set in production config; drawing is switched off later (`BaseScene.ts:1513`).

### 2.2 Text

- Each username is its own `Phaser.Text`: `fontSize: "4px"`, `fontFamily: "monospace"`, `resolution: 4`, with a 1 px shadow (`BaseScene.ts:1932-1957`). Each one owns a canvas and a GPU texture, and also gets an Arcade physics body (`:1953`).
- Why names are soft: a system monospace face antialiased into a 16 px raster, sampled nearest, squeezed to 12 px at zoom 3, then upscaled again by the browser on any screen with a pixel ratio above 1.
- NPC labels use `BitmapText` ("Teeny Tiny Pixls") on a nine-patch (`containers/Label.ts`). Chat bubbles use `BitmapText` ("pixelmix") for ASCII and a `Text` fallback otherwise (`containers/SpeechBubble.ts`).

### 2.3 Per-player cost

One remote player (`containers/BumpkinContainer.ts`, `BaseScene.createPlayer`):

- A `Container` with an Arcade body, a shadow sprite, a body sprite, the name `Text` with a second Arcade body, an interactive hit area, a Phaser `Group` for reactions, plus aura sprites and two particle emitters if they wear an aura.
- The `Group` (`BumpkinContainer.ts:156`) is never destroyed, so each departed player leaks one until scene shutdown.
- **Spritesheets:** texture key is the outfit's token URI. A new outfit triggers two network loads from the animation service (idle/walk/dig/drill, then wave/jump), 96×64 px frames, 58 frames in total (`BumpkinContainer.ts:274-389`, `lib/animations.ts:35-40`). Dance and fishing sheets load on demand.
- Estimated from frame area: about 1.4 MB of GPU memory per unique outfit. 600 unique outfits is about 850 MB and 1,200 image requests on joining a full room. Not measured.
- No `textures.remove` or `anims.remove` exists anywhere in the world code. Textures and animations live for the session.
- Every unique outfit is its own texture, so players do not batch.

### 2.4 Update loop

`BaseScene.update()` (`:1985-1996`) runs these every frame:

| Step                                               | Cost                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| `syncPlayers` (`:2241-2277`)                       | full pass over every player in the room, allocates `Object.keys`       |
| `updateClothing` (`:2279-2291`)                    | full pass                                                              |
| `renderPlayers` (`:2421-2509`)                     | full pass: lerp, `setDepth`, a `physics.world.overlap` call per player |
| `updateUsernames` (`:2293-2316`)                   | full pass with `getByName`                                             |
| `updateFactions` (`:2328-2344`)                    | full pass with `getByName`                                             |
| `updatePets` (`:2363-2419`)                        | full pass over pets                                                    |
| Plaza `syncPlaceables` (`PlazaScene.ts:1204-1235`) | full pass over buds                                                    |

- These passes cover every player in the room, including players in other scenes, who are filtered out inside the loop.
- `setDepth` is called on every player every frame, and Phaser's depth setter queues a full display-list sort unconditionally.
- About two dynamic Arcade bodies per remote player; the physics tree is rebuilt every 60 Hz step.
- Every remote player is interactive, so pointer moves hit-test all of them.
- No culling, no cap on rendered players, no level of detail.

### 2.5 Netcode (client side)

- Room capacity on the client: `MAX_PLAYERS = 125` (`lib/availableRooms.ts:3`). Seven hard-coded servers (`mmoMachine.ts:111-154`), each one room shared by all scenes.
- Position sends: `{x, y}` on message type `0`, at most every 100 ms while moving (`BaseScene.ts:88, 2214-2239`).
- The client receives every player, pet, bud and message for every scene and filters by `sceneId` locally.
- No `onAdd`/`onRemove`/`onChange` listeners on players, pets or buds. Everything is polled per frame (2.4).
- Interpolation is `Linear(current, target, 0.05)` per frame (`BaseScene.ts:2464-2465`): no timestamps or buffer, and it converges about twice as fast at 120 Hz as at 60 Hz.
- Listener leaks: `changedata-mmoServer` registered on every scene `create` and never removed (`BaseScene.ts:1652-1661`); shutdown cleanup uses `.on` not `.once` (`:1639`); `state.actions.onAdd` never removed (`PlazaScene.ts:984`).

### 2.6 React

- `World.tsx:139,160` uses `useActor(gameService)` and `useActor(mmoService)`, so the MMO tree re-renders on every transition of either machine. `mmoService.onStop(...)` is called on every render (`:161`).
- `Phaser.tsx:90,100` and `WorldHud.tsx:67` select the whole game state.
- No React component subscribes to the player list, which is good; keep it that way.

### 2.7 Map

- `seasonal_plaza.json`: 55×32 tiles, 79 tile layers of which about 23 are visible after season filtering (`PlazaScene.ts:746-782`), one 1024×2048 tileset, no animated tiles.
- About 18 NPC containers plus a dozen always-animating decoration sprites.

## 3. What the farm already solved

The Phaser farm (`src/features/farmEngine/`, docs in `docs/phaser-farm-migration/`) is the reference. Read `ARCHITECTURE.md` there first.

**Resolution strategy** (`core/engineHost.ts:181-234`, `core/rendering.ts`, `core/camera.ts`):

- Canvas buffer is CSS size × DPR, displayed with `scale.zoom = 1 / DPR`.
- World is drawn at native art size; the camera does all magnification: `zoom = DPR × PIXEL_SCALE × userZoom`.
- `pixelArt: false` set explicitly (it defaults to true when `scale.zoom !== 1`), `antialias: true`, `antialiasGL: false`, `roundPixels: true`, and every art texture gets `setFilter(NEAREST)` at load.
- DPR follows the real device ratio including fractions, capped at 2 on phones and 4 on desktop, with a 6-megapixel buffer budget (`budgetedDpr`).
- Text is `Phaser.Text` rasterised at `resolution: DPR × PIXEL_SCALE` and counter-scaled, then re-rasterised once the webfont loads (`components/pixelText.ts`, `components/outlinedText.ts`).
- The camera snaps drawn scroll to the device-pixel grid and keeps the true fractional scroll (`keepTrueScroll` in `core/camera.ts:671-707`).

**Directly reusable, framework-only modules:**

| Module                                                                          | Use                                                                                              |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `core/rendering.ts`                                                             | `DPR`, `IS_COARSE_POINTER`, `budgetedDpr`                                                        |
| `core/framePacer.ts`                                                            | `installFramePacer`: real frame cap, idle rates, power profiles                                  |
| `core/culling.ts`                                                               | `installCameraCulling`                                                                           |
| `core/renderTargets.ts`                                                         | `trimUnusedRenderTargets`                                                                        |
| `core/assets.ts`                                                                | `queueImage`, `queueSpritesheet`, `runLoader`, `addCanvasSheet`, frame extrusion, atlas aliasing |
| `core/pixelArt.ts`                                                              | `nativeScale`, `fitWidth`, baked outline and grayscale textures                                  |
| `components/pixelText.ts`, `outlinedText.ts`, `LabelChip`, `SpeechBubbleSprite` | crisp text and labels                                                                            |
| `bridge/subscriptions.ts`                                                       | `subscribeSelector`, `shallowRecordEquals`                                                       |
| `core/uiFont.ts`                                                                | player font setting for canvas text                                                              |

**Not directly reusable:** the game config and resize debounce are private to `engineHost.ts`, and `keepTrueScroll` is private to `camera.ts`. Extract them into shared helpers; do not copy them.

**Measurement:** `docs/phaser-farm-migration/scripts/perf/` is a headless-Chromium rig that runs a production art-mode build and records GL calls, memory, allocations, GC and long tasks. Dev builds are not valid for timing.

## 4. Client spec

Ordered by dependency. Each numbered item is one PR unless stated.

### 4.1 Measurement first

1. **Synthetic crowd mode.** A dev-only way to load any world scene with N fake remote players and no server: a fake room state that feeds the same code path as Colyseus, with configurable count, share of unique outfits, share moving, and share with auras and pets. It must run in art mode (`VITE_API_URL=`) so the perf rig and PR previews can use it.
2. **World perf rig.** Extend the farm rig with world scenarios: stand still, walk across the Plaza, join a full room, switch scene. Populations 50, 150, 300, 600, all in the Plaza, in two layouts: spread evenly, and clustered at the spawn. Phone and desktop profiles. Record frame time percentiles, draw calls, texture count and GPU memory, allocations per frame, and long tasks.
3. **Record the baseline** on `main` before any change and commit the numbers next to this spec. Every later PR reports its delta against it.

### 4.2 Rendering foundation (crisp pixels and text)

4. **Extract shared engine config** from `farmEngine/core/engineHost.ts` into a helper both games call: DPR-sized buffer, `scale.zoom = 1/DPR`, `pixelArt: false`, `antialiasGL: false`, `disablePreFX`, mobile batching settings, debounced resize. No behaviour change for the farm.
5. **Move the world onto it.**
   - Camera zoom becomes `DPR × worldScale`, where `worldScale` replaces the 3-or-4 constant. Pick it from viewport size so the visible world area matches today as closely as possible; remove the hard-coded `* 4`.
   - Add a real resize handler.
   - Every world texture gets NEAREST at load (route world loads through `queueImage`/`queueSpritesheet`, or set the filter in the existing loaders).
   - Tilemap: verify no seams at fractional zoom; the tileset already has margin 1 and spacing 2.
   - Remove `arcade.debug: true`.
   - This changes every scene that extends `BaseScene`, the giveaway scenes and the portal example. Check each one.
6. **Crisp names.** Replace the per-player `monospace` `Text` with the farm's text path at device resolution, using the game's UI font. Remove the physics body from name tags. See 4.3 for how many names exist at once.
7. **Crisp labels and bubbles.** Move NPC labels, chat bubbles and reaction counters to the farm components where they are a drop-in; keep `BitmapText` where it is already sharp at the new resolution.

Items 5 to 7 are UI changes. Each needs before/after screenshots on desktop and mobile per the PR template.

### 4.3 Per-player cost

8. **Event-driven roster.** Replace the per-frame polling passes with Colyseus `onAdd`/`onRemove`/`onChange` (or whatever the new protocol in section 5 provides) feeding one scene-local roster of players in this scene only. Username, faction and clothing update on change events, not per frame.
9. **One update pass, visible players only.** A single loop over the scene roster per frame that interpolates position. Animation state, depth and visibility work only for players inside the camera plus a margin. `setDepth` only when the rounded `y` changes.
10. **Time-based interpolation.** Keep a short snapshot buffer per remote player and render about 100 to 150 ms in the past, interpolating between snapshots by time. Identical at any refresh rate, and tolerant of a lower server send rate.
11. **Physics off remote players.** Remote players need no Arcade body. Replace the hidden-area overlap check with a point-in-polygon test run when a player's position changes. The local player and NPC colliders keep their bodies.
12. **Culling.** Install the farm's camera culling. Off-screen players are not animated, not depth-sorted and not rendered. Containers are skipped by that culler, so either cull bumpkins explicitly in the roster loop or flatten the bumpkin into non-container objects.
13. **Crowd level of detail.** With 200 to 300 players on screen this is always active in a full Plaza:
    - Full detail (name, aura, pet, reactions) for the nearest N, with priority for people the player follows or is interacting with.
    - Body only for the rest; name shown on hover or tap.
    - Names must not pile up into an unreadable block: de-overlap or thin them in dense clusters.
    - Consider a player setting for crowd density.
    - Budgets differ for phone and desktop and come from the rig, not from guesswork.
    - This is a visible product change. Propose the numbers and get sign-off before building.
14. **Input.** One pointer handler that picks the nearest visible player under the pointer, instead of an interactive hit area per player.
15. **Frame pacing.** Install the farm frame pacer: real cap, lower rate when idle or unfocused, pause when hidden.

### 4.4 Textures

16. **Prioritised, bounded outfit loading.** A load queue with a concurrency limit, ordered by distance to the local player, only for players in this scene. Players wait as silhouettes, as they do now.
17. **Smaller sheets.** Load only idle and walk up front; wave, cheer, dig and drill on demand like dance and fishing already are. Check with the animation service owner whether it can serve an idle+walk-only sheet and tightly cropped frames; the bumpkin occupies a small part of each 96×64 frame.
18. **Shared atlas pages.** Pack loaded outfits into a small number of runtime atlas pages (`addCanvasSheet` or a render-texture page), with frame extrusion, so all bumpkins batch into a few draw calls.
19. **Release.** Reference-count outfit textures and animations; free them with a short grace period after the last user leaves the scene. Hard cap on loaded outfits with least-recently-used eviction; players over the cap show a generic look.
20. **Fix the session leaks:** the reaction `Group` per player, the duplicate `anims.create` calls on every leave, and the listener leaks in 2.5.

### 4.5 React

21. Replace `useActor(gameService)` / `useActor(mmoService)` in `World.tsx` and the whole-state selectors in `Phaser.tsx` and `WorldHud.tsx` with narrow module-scope selectors. Move the `onStop` registration into an effect. Bridge game state into scenes with `subscribeSelector` instead of whole-state `registry.set`.

## 5. What the client needs from the server

Details and options are in the private server document. The contract, at the level this repo can state:

- **Only this scene's players.** The client should receive position updates only for players in its own scene. With everyone in the Plaza this saves little there, but it keeps the other scenes cheap.
- **Compact positions.** Integer positions, batched per tick, at 5 to 10 Hz. With interpolation from item 10, 5 Hz may be enough. This is the main lever now: with 600 in one scene the per-mover byte cost and the send rate set the bandwidth.
- **Distance-based detail, if the numbers need it.** Players far outside the view can update less often. Only build this if the compact batch alone misses the bandwidth budget.
- **Identity separate from movement.** Username, outfit and faction arrive once per player on scene enter and on change, not with movement.
- **Pets derived on the client.** A pet follows its owner; its position does not need to be sent.
- **Reconnect without rejoin.** A short dropped connection resumes the session.
- **Capacity.** Room cap and the client's `MAX_PLAYERS` rise together, behind a flag, after the load test passes. The seven named servers stay for now (decided 2026-12-15, for feature compatibility); joining them into one server is a later step.

Any protocol change is a two-repo change and must ship together, with old clients handled during rollout.

## 6. Rollout

- Phases 4.1 and 4.2 are independent of the server and can ship first.
- Gate behaviour changes behind a flag in `src/lib/flags.ts`, mirrored in the API repo.
- Raise the population cap in steps (125 → 200 → 300 → 600), watching the rig numbers and server metrics at each step.
- Keep one user-visible change per PR.

## 7. Risks

- **Zoom change touches every scene.** Anything positioned in screen space or assuming zoom 4 will move. Budget time for a scene-by-scene pass.
- **Fractional camera zoom and tile seams.** Verify on 125% and 150% Windows scaling.
- **Animation service load and cost** if sheet formats change.
- **Crowd LOD is a product decision,** not only an engineering one.
- **Two games, one GL context rule.** The world currently calls `releaseFarmEngineNow()` before booting. Merging the world into the farm's persistent engine host would remove a reboot on every farm↔world trip but is a larger refactor and is out of scope here; note it as a follow-up.
- **Estimates in this doc are not measurements.** Memory and bandwidth figures come from frame sizes and encoding rules. Phase 4.1 replaces them with real numbers.
