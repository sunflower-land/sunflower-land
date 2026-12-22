# Phaser Farm Engine — Architecture Guide

The engine is a fresh module, deliberately **not** built on `src/features/world`'s patterns. Everything here is designed around one idea:

> **The game machine is the single source of truth. Phaser is a projection of it, exactly like React is today.**

And one boundary:

> **Everything rendered on the game layer is Phaser. React renders only screen-space UI.**
> If it draws on the world — crops, boats, NPCs, rafts, the expand icon and its requirement label chips, progress bars and inline timers, corner status icons, floating +N text, decor — it is Phaser, even when it's clickable, even when it's "just a label". The test: does it pan/zoom with the world? Then it's game-layer → Phaser. React keeps exactly three things: the HUD, modals, and hover popovers/tooltips. The handshake is always the same: Phaser draws and detects; clicks open React UI through the bridge (`farmModal.open(...)` / `openModal(...)`), hovers drive popovers through `bridge.hover`. Whole in-world components must never be hosted in the DOM overlay "because it's easier" — that was tried (a zoom-scaled "world plane") and removed.
>
> In-scene UI building blocks live in `components/`: `ProgressBarSprite` (the DOM Bar + pixel-font time label), `LabelChip` (Label-style chips), `playYieldFloat` (+N feedback), `pixelText` (the `font-pixel` face at DOM sizing).

React components re-render when selected state changes; our Phaser renderers do the same thing — subscribe with a selector, and reconcile display objects when the selected slice changes. Input goes the other way: pointer events dispatch the same xstate events React dispatches today. Phaser never mutates game state locally.

```
                    ┌─────────────────────────────────┐
                    │   gameMachine (xstate)          │
                    │   events/ handlers (unchanged)  │
                    └─────────────────────────────────┘
                       ▲                      │
         send("crop.harvested")      subscribe(selector)
                       │                      ▼
┌──────────────────────┴──────┐   ┌────────────────────────────┐
│  Phaser input               │   │  EntityRenderers           │
│  (pointer, drag, keyboard)  │   │  sync(slice) → reconcile   │
└─────────────────────────────┘   │  Phaser display objects    │
                                  └────────────────────────────┘
                                              │
                                     world→screen anchors
                                              ▼
                                  ┌────────────────────────────┐
                                  │  React overlay             │
                                  │  (hover popovers, modals,  │
                                  │   HUD)                     │
                                  └────────────────────────────┘
```

## Module layout

```
src/features/farmEngine/
├── FarmPhaser.tsx            # React mount component (the only React→Phaser entry point)
├── core/
│   ├── rendering.ts          # DPR supersampling model (see "Rendering model")
│   ├── coordinates.ts        # grid↔world↔screen transforms, the ONE place y-inversion lives
│   ├── camera.ts             # pan (drag-scroll parity), pinch/wheel zoom (0.5–1 range parity), scroll restore
│   ├── assets.ts             # URL-as-key loader helpers, per-texture NEAREST opt-in
│   ├── clock.ts              # scene-level ticker replicating useNodeTimer semantics for renderers
│   ├── clickable.ts          # the one clickable affordance (cursor + click + hover callback)
│   ├── depths.ts             # paint-order bands mirroring Land.tsx
│   └── sounds.ts             # Howl effects callable from Phaser code
├── components/               # in-scene UI building blocks (game-layer, not React)
│   ├── ProgressBarSprite.ts  # the DOM Bar art + pixel-font time label
│   ├── LabelSprite.ts        # Label-style chips (LabelChip)
│   ├── YieldFloat.ts         # transient +N feedback
│   └── pixelText.ts          # the font-pixel face at DOM sizing
├── bridge/
│   ├── GameBridge.ts         # typed facade handed to the scene: dispatch() + select()/subscribe()
│   ├── subscriptions.ts      # selector subscription helper (selector + equality fn → callback)
│   ├── anchors.ts            # world-position → screen-rect anchor registry (Phaser side)
│   └── useWorldAnchor.ts     # React hook: subscribe to an anchor, position an overlay element
├── scenes/
│   └── FarmScene.ts          # thin conductor: creates layers + renderers, owns nothing else
├── layers/                   # non-entity scenery, one class per Land.tsx background concern
│   ├── OceanLayer.ts         # tiled ocean (seasonal variant)
│   ├── LandBaseLayer.ts      # LEVEL_IMAGES composite, origin-centred
│   ├── DirtLayer.ts          # dirt/path autotiling (port of DirtRenderer edge logic)
│   ├── CloudsLayer.ts        # dynamic + static clouds
│   ├── WaterDecorLayer.ts    # swimmers, snorkler, shark fin, mushroom island, fins
│   └── BoatsLayer.ts         # Pete's raft, restock/Discord boats, upgrade raft, event rafts
├── entities/
│   ├── EntityRenderer.ts     # the base contract (below)
│   ├── registry.ts           # RENDERERS: state slice key → renderer class (the Land.tsx islandElements map, reborn)
│   ├── npc/NPCSprite.ts      # composited idle bumpkin from the animation service's spritesheets
│   ├── UpcomingExpansionRenderer.ts # expand icon / pontoon / reveal marker
│   ├── crops/CropRenderer.ts
│   ├── resources/            # ResourceNodeRenderer base + Tree/Mineral(config)/Oil/LavaPit/... renderers
│   ├── collectibles/…        # metadata-driven static renderer + per-name special renderers
│   ├── buildings/…
│   └── characters/…          # bumpkin, farm hands, buds, pets
├── landscaping/
│   ├── LandscapingController.ts  # enters/leaves edit mode from machine state, grid overlay, dim
│   ├── GhostPlaceable.ts         # drag ghost, collision tint, keyboard nudge, multi-place
│   └── MoveController.ts         # drag/flip/remove of placed entities (MovableComponent's replacement)
├── eventBanners/             # "Auction is live!" and other live events: played on a see-through canvas above the HUD, over the farm or the world; takes no input
├── overlay/
│   ├── FarmOverlay.tsx       # React portal layer above the canvas; renders anchored hover UI
│   ├── FarmModals.tsx        # one React modal per FarmModalName — the UI half of in-world clicks
│   ├── CropsUI.tsx           # crop hover TimerPopover
│   └── ResourcesUI.tsx       # node hover popovers, no-tool warnings, chest-reward host
└── dev/
    ├── DevHarness.tsx        # standalone route on offline farms (landDataStatic/Dynamic) for rapid iteration
    └── parity.ts             # screenshot-diff helpers
```

Naming note: "renderer" is the operative word everywhere. If a class in this module contains game rules (timing math, yield logic, collision rules), it's in the wrong repo layer — import it from `src/features/game/` instead.

## The bridge (the part that must not become the world's registry-bus)

`FarmPhaser.tsx` constructs one **`GameBridge`** object and passes it to the scene via scene `init` data — not via `game.registry`, not via globals.

```ts
interface GameBridge {
  // Phaser → machine. Same events, same payloads as React dispatches today.
  dispatch: <T extends GameEventName>(
    event: T,
    payload: GameEventPayload<T>,
  ) => void;

  // Machine → Phaser. Fine-grained, selector-based — never whole-state pushes.
  select: <S>(selector: (state: MachineState) => S) => S;
  subscribe: <S>(
    selector: (state: MachineState) => S,
    onChange: (slice: S) => void,
    equals?: (a: S, b: S) => boolean,
  ) => Unsubscribe;

  // UI prefs from GameProvider Context (selectedItem, showTimers, showAnimations, …)
  ui: UiPrefsBridge;

  // Landscaping child machine access (typed, replaces getSnapshot().children.landscaping casts)
  landscaping: LandscapingBridge;
}
```

Rules, written down so they survive code review:

- **No `game.registry` for app state.** The registry pattern in `world/Phaser.tsx` is the primary thing we're not repeating.
- **No whole-state snapshots.** `world` does `registry.set("gameState", state)` + a global `"gameStateUpdated"` emit on every machine transition, so every consumer wakes on every change. Here, every consumer declares a selector and an equality function; `subscribe` is implemented on `gameService.subscribe` with memoized selector results (the non-React equivalent of `useSelector`). A renderer that owns `state.crops` never hears about a tree chop.
- **Every subscription returns an unsubscribe and every owner disposes it** in `destroy()`. The world's single-`listener` manager singletons (`npcModalManager` et al.) leak by design; nothing here may.
- **No `window` CustomEvents.** Settings (audio, timers visibility, animations) flow through `bridge.ui` subscriptions.
- **Phaser code never imports React; React code never reaches into scene internals.** The bridge and the anchor registry are the only two crossing points.

## EntityRenderer contract

One renderer instance per **entity type** (not per entity). It owns the full lifecycle of its display objects, keyed by entity id — a miniature reconciler, which is exactly how React's keyed lists behave today:

```ts
abstract class EntityRenderer<S> {
  constructor(
    protected scene: FarmScene,
    protected bridge: GameBridge,
  ) {}

  /** Selector for this renderer's slice, e.g. (s) => s.context.state.crops */
  abstract selector(state: MachineState): S;
  equals(a: S, b: S): boolean; // default: shallow/keyed compare

  /** Called on mount and whenever the selected slice changes. Reconcile:
   *  create objects for new ids, update changed ones, destroy removed ones. */
  abstract sync(slice: S): void;

  /** Per-frame needs only (sprite animation, bee flight). Most renderers don't override. */
  update(time: number, delta: number): void;

  destroy(): void; // unsubscribe + destroy all owned objects
}
```

`FarmScene.create()` iterates `entities/registry.ts`, instantiates each renderer, and wires `bridge.subscribe(r.selector, r.sync, r.equals)`. That registry file is the successor of `Land.tsx`'s `islandElements` arrays — **adding a new entity type to the farm means adding one line there plus one renderer class.** That is the whole "where do I add things" answer.

### Interaction pattern inside a renderer

Pointer handlers dispatch and stop — no local state mutation, no optimistic bookkeeping beyond what React does today (e.g. the harvest proc animation fires on dispatch, then `sync` reflects the authoritative result):

```ts
sprite.setInteractive({ useHandCursor: true });
sprite.on("pointerdown", () => {
  this.bridge.dispatch("crop.harvested", { index: id });
  // machine transition → subscription fires → sync() redraws the plot as empty
});
```

Timers do not tick per-entity. `core/clock.ts` re-implements `useNodeTimer`'s semantics (`now`, `readyAt`, `speed`, boost-window aware via the same `computeReadyAt`/`workAccruedAt` imports from `src/features/game/lib/boostWindows.ts`) and renderers register `{readyAt, onStage}` callbacks; the clock batches stage-boundary changes so a 500-plot farm does one pass per second, not 500 intervals.

## Coordinate system

Single source of truth in `core/coordinates.ts`, replicating `MapPlacement.tsx` exactly:

- Source art is 16px/tile (`SQUARE_WIDTH`). **Phaser world units = source pixels**, world origin (0,0) at the centre of the land base image (its art is authored origin-centred — see the doc comment in `LandBase.tsx`). Grid → world: `worldX = x * 16 + oX`, `worldY = -(y * 16) - oY` (game +y is up; the y-flip lives here and nowhere else).
- Parity zoom is achieved by **camera zoom = `DPR` × `PIXEL_SCALE` (2.625) × user zoom (0.5–1)** — never by scaling sprites. (Note the world uses zoom 3/4; the farm keeps its own 2.625 convention for feel parity.)

## Rendering model (project-ii's, adopted)

Pixel _placement_ parity with the DOM is not the goal; pixel _consistency_ is — every texel the same size on screen. The DOM farm's fractional 2.625× magnification makes texels alternate 2 and 3 CSS px; we render "blown up, then zoomed" instead (see `core/rendering.ts`, patterned on the sibling project-ii repo):

- **Backing store at physical resolution**: the canvas is sized `CSS px × DPR` (DPR = device ratio, integer-clamped 2–4) and squeezed back via `scale.zoom = 1/DPR`; the camera zooms by DPR on top of the art zoom. Texel-size variation shrinks to a physical pixel — a fraction of a CSS pixel — and the browser's final composite is a clean integer downscale. Low-density displays supersample at 2×.
- **Global LINEAR, per-texture NEAREST**: `render: { pixelArt: false, antialias: true, roundPixels: true }` (pixelArt must be _explicitly_ false — it defaults on when `scale.zoom !== 1` and force-kills antialiasing). Every texture loaded through `core/assets.ts` opts into NEAREST; vector Graphics/text stay antialiased at native res.
- **Never a `TileSprite`** — it blurs NEAREST texels in WebGL. Tile by stamping plain images (the ocean stamps into one `RenderTexture`).
- **Camera/pointer maths are in buffer pixels** throughout; only the anchor projection divides by DPR to hand CSS px to the React overlay.
- **Canvas-only input**: `input: { windowEvents: false }` — Phaser defaults to ALSO listening at window level, which made HUD/modal clicks pan the camera and click plots through the UI (found the hard way: selecting a seed in the inventory silently panned the world). With canvas-only input, a `pointerdown` on the canvas takes pointer capture so a drag released over a DOM element still delivers its `pointerup`. Belt-and-braces on top: `game.input.enabled = false` while any farm modal is open.
- Clickable affordance: `core/clickable.ts` = hand cursor + click + hover callback, deliberately **no visual hover effect** for now (a scale-up was tried and rejected); when a treatment is chosen it goes there so every interactive object picks it up at once.
- Painter's algorithm parity: `Land.tsx` sorts tiles first, then non-colliding, then by descending grid `y`. Renderers set `depth` from the same comparator (`depth = DEPTH_BAND[kind] + worldY`); mushrooms keep their explicit always-on-top band (React `z=99999`).
- Sub-tile offsets `oX/oY` are render-only, exactly as today — collision/AOE/grid math (`detectCollision`, `makeGrid`, `isWithinAOE`) is imported unchanged and operates on grid coords.

## Camera & viewport

Must match the DOM farm's feel before parity means anything:

- Drag-pan replaces `react-indiana-drag-scroll`; interactive entities call `event.stopPropagation()`-equivalents the way `data-prevent-drag-scroll` does today.
- Pinch/wheel zoom clamped 0.5–1 around the same origin behaviour as `ZoomProvider`.
- Initial scroll centred on the land base + sessionStorage scroll restore (`islandScroll.ts` semantics).
- Gameboard bounds: `84×56` grid units plus the expansion-count offset from `Land.tsx` (`offset = ceil(sqrt(expansions) * 10 / 2) * 2`).

## React overlay (hover popovers, modals, HUD)

Everything HUD-level stays in the existing React tree, untouched. HOVER popovers/tooltips (and only those — see the boundary rule) render in **`overlay/FarmOverlay.tsx`** — an absolutely-positioned DOM layer over the canvas — positioned by the **anchor bridge**:

1. A renderer registers an anchor: `bridge.anchors.set(id, { worldX, worldY, width, height })` (and removes it on destroy).
2. The Phaser side projects anchors world→screen through the camera each time the camera moves/zooms (not per frame), publishing screen rects.
3. React components use `useWorldAnchor(id)` to get a live screen rect and render the existing `TimerPopover` / `InnerPanel` at that position.

This means **zero rewrite of the popover/panel components** (`TimerPopover.tsx`, `Panel.tsx`) and pixel-identical hover UI. Hover/click intents originate in Phaser (`pointerover` → `overlayController.show("timer-popover", anchorId, props)`), flow through a small typed overlay store — **multi-listener, subscription-based; not a single-`listener` manager singleton like `npcModalManager`**.

Modals are simpler: they're screen-centred. A Phaser click either dispatches a machine event, opens a global modal (`bridge.openModal(type)` → the existing `ModalProvider`), or opens an **in-world modal** (`bridge.farmModal.open(name)` → `overlay/FarmModals.tsx`, which hosts one React modal per `FarmModalName` — the snorkler dialogue, Pete's tabs, the restock shipment, the island-upgrade flow, expansion requirements...). Adding a new in-world interaction = sprite + click in a renderer, a name in `FarmModalName`, a case in `FarmModals`. The `SHOW_MODAL` state-map modals keep working unchanged.

The Terrarium is the exception: it has no modal. Its cabinet pops up over the farm, drawn in Phaser (`features/terrarium/TerrariumScene.ts`), because its contents are meant to be dragged and animated. It opens through `farmModal.open` like the rest, but `FarmModals` mounts a host that plays the scene on the canvas over the HUD (`eventBanners/bannerOverlay.ts`) and counts it as an open modal.

## Landscaping mode

The `landscapingMachine` is untouched; only its two DOM-bound views are replaced:

- `Placeable.tsx` (ghost) → `GhostPlaceable.ts`: Phaser-native drag on a tinted ghost sprite, grid snap at `16`px world units (or 1px in pixel-perfect mode, `p` key), arrow/WASD nudge, `detectCollision` per tick, green/red tint, `PLACE`/`UPDATE` events to the machine as today. This retires the DOM-measurement hack (`getBoundingClientRect` on `#genesisBlock` + scroll-container offsets) entirely — the engine knows its own camera transform.
- `MovableComponent.tsx` (1696 lines wrapping every placed entity) → `MoveController.ts`: on entering landscaping state, entity renderers mark their objects draggable; drag-end dispatches `getMoveAction(name)` with grid coords; `FLIP`/`REMOVE`/`BLUR` flow to the landscaping child machine through `bridge.landscaping`. The overlap-disambiguation menu becomes an anchored React overlay.

`LandscapingGrid`'s CSS grid lines become a `Phaser.GameObjects.Grid`/TileSprite; the dim overlay a screen-space rectangle.

## Asset pipeline

Strict parity means **the same PNGs**. The existing code imports them as URLs via Vite (`LEVEL_IMAGES`, `CROP_LIFECYCLE`, `alternateArt.ts` variants, `SUNNYSIDE`), so:

- Phase 0 builds `core/assets.ts`: `load(scene, key, url)` helpers that take the **existing imported URL maps** as manifests — no parallel asset lists to drift out of sync. Texture keys are derived from URLs.
- Load what the current farm needs (its biome + season + placed items), not the whole catalogue: a manifest builder reads `GameState` and emits the load list; landscaping/placement lazily loads on demand.
- Spritesheets already used by `SpriteAnimator` (mushrooms, harvest proc, tree shake, depleting animations) map 1:1 onto `Phaser.Textures` spritesheet loading with the same frame counts.
- Later optimization (post-parity): atlas packing. Not during the port.

## Engine lifetime, loading and surface transitions (2026-11-16)

**One `Phaser.Game` for the session** — `core/engineHost.ts`. Each surface (farm, home, barn, …) is a `FarmScene` added to that game on mount and removed on unmount; the canvas is re-parented into the mounting `FarmPhaser`'s container. The WebGL context, compiled pipelines, global animations and the texture cache therefore outlive a hop. The game is destroyed only when nothing re-acquires it within `RELEASE_GRACE_MS` (leaving for a non-farm route). Consequences to keep in mind:

- Scene keys are unique per mount (`nextSceneKey`). Never look a scene up by a fixed key or assume `game.scene.scenes[0]` — use `window.__farmScene` (harness) or `game.scene.getScenes(true)[0]`.
- Anything registered on the **game** (not the scene) must be idempotent or removed on scene teardown: input pointers, pipelines, `game.events` listeners, textures created under fixed keys.
- `FarmScene.dispose()` is called by the mount **before** the scene is stopped. Phaser's own plugins handle `SHUTDOWN` first, so a teardown hung off `SHUTDOWN` finds the camera already gone.

**Loading is per renderer, not per scene** — `core/assets.ts`. `queueImage` / `queueSpritesheet` record what a caller queued; `runLoader(scene)` resolves when _that caller's_ files have settled (loaded or failed), not when the scene's loader drains. The queue calls and the `runLoader` call must sit in the same synchronous block. A failed file settles too, so one bad URL can't hang a renderer.

**Reveal** — a scene starts veiled (camera faded to `VEIL_COLOR`) and dissolves in as soon as its GROUND has drawn: the renderers with `gatesReveal = true` (ocean, land base, dirt, the interior backdrop), plus `REVEAL_GRACE_MS` for the rest to make it. Anything still loading after that fades in as it is added to the scene (`fadeArrivals`). Don't gate the reveal on entity renderers — their art comes from several CDNs and one slow host would hold the whole screen. `EntityRenderer.mount()` wraps `sync` so a throwing renderer logs and settles instead of blocking.

**What boot actually costs** (measured, a 33-expansion swamp farm): ~360 textures, 300 of them 64x64 or smaller, 3.75 megapixels in total (14MB on the GPU, ~20ms to upload). About 200 are separate requests to the image CDN (`SUNNYSIDE` art). So boot is bound by round trips: (requests / `maxParallelDownloads`) x latency. The CDN also serves that art `max-age=0, must-revalidate`, so every visit re-validates all of it. The atlas below removes most of those requests; cacheable headers on the CDN are still not done.

**Texture atlas** — `scripts/atlas/pack.js` packs every small static image in the images repo (3,238 sprites, 128px or less a side) into 2048x2048 pages under `src/assets/atlas/` and writes `core/atlasManifest.ts`. In `core/assets.ts`, `queueImage` turns any CDN URL found in the manifest into an ALIAS texture: same key as before (no call-site changes), one frame pointing into the shared page, sharing the page's `TextureSource` so there is one GPU texture per page. Flowers live on their own page, loaded only when a flower is first asked for. Rules:

- **Re-run the packer on every images release** (`node docs/phaser-farm-migration/scripts/atlas/pack.js <images checkout>/assets <tag>`), from a checkout of the RELEASE tag — mainnet's `/game-assets` serves the latest release, not `main`. A frame in the atlas wins over the CDN file, so art changed upstream keeps its old pixels until then. New files just load from the CDN.
- Never size anything from `getSourceImage()`: for an alias that is the whole page. Use the frame, `textures.get(key).get().width`.
- `queueSpritesheet` drops an alias with the same URL and loads the real file. Sheets, animated art and anything over 128px are not in the atlas.
- If a page fails to load, its art falls back to individual files. `localStorage["phaserFarm.atlas"] = "off"` disables the atlas for comparison.

**Leaving** — route changes started by the engine or its overlay go through `bridge.navigateTo`, which runs `scene.leave()` (input goes deaf, no animation) before navigating. Use it rather than `useNavigate` for any surface-to-surface hop.

**Warm hops swap, they don't fade** (2026-12-08, player feedback) — like the DOM routes, the surface being left stays on screen until the next one is drawn. On unmount, `FarmPhaser` keeps a revealed scene (`holdScene`: paused, deaf, still drawn) instead of stopping it; the next mount takes it (`takeHeld`) and builds its scene with `handoff: true` (camera hidden, no veil, clear colour unchanged). At the reveal the new camera turns on and `onHandoff` hides the old scene in the same frame, then stops it. A held scene nobody takes is stopped after `HOLD_UNCLAIMED_MS`. The veil and dissolve now apply only to a cold boot (under the boot cover) or a mount with nothing held.

**Boot cover** — `overlay/FarmLoading.tsx` is opaque only on a cold boot (engine just created), shows real progress (`loadProgress`), and lifts with `scene.revealed`. On a warm hop it renders nothing unless the surface is slow.

**Per-action cost rules** (measured on a production build; the dev build's React overhead hides everything):

- Renderer selectors run synchronously inside `gameService.send`, i.e. on the player's tap. Keep them to cheap slice reads. A selector that has to _derive_ something expensive sets `selectorIntervalMs` and is evaluated from the frame loop instead (`BoatsLayer`, `UpcomingExpansionRenderer`).
- React overlay components must not subscribe to the whole game state while idle. `FarmModals` mounts its body only while a modal is open; `CropsUI` mounts only the hovered plot.
- `FarmPhaser` is memoised because `Game.tsx`'s `GameContent` re-renders on every machine transition.

**Camera position is fractional; only the drawn frame is snapped** — `FarmCameraController.keepTrueScroll`. Phaser's `roundPixels` floors the camera scroll to whole WORLD units (source pixels, 5.25 device px) every frame and writes it back, which made slow pans dead in one direction, 2.6x too fast in the other, and stalled every glide. The camera's `roundPixels` is off; `preRender` is wrapped to snap to the device-pixel grid for drawing and then restore the true scroll. Don't re-enable `roundPixels` on the camera, and don't derive anything from a scroll value read back across frames expecting it to be whole.

**Zoom** — wheel/trackpad zoom eases toward a target (`tickZoom`) and pins the world point under the cursor, captured once per gesture (`pinZoom`).

**Feedback effects** — `core/juice.ts`: `press` (1px dip while held, wired into `makeClickable`), `hitFlash`, `burst` (1px palette chips), `hop`/`settle` (whole-pixel steps). Rules: whole source pixels, no scale tweens, no glows, no camera shake, always gated on `showAnimations`. Resource nodes call `this.impact(id, material, "tap" | "break")`; crops `puff`; landscaping `thud` on a drop.

**Measuring** — set `localStorage["phaserFarm.hooks"] = "1"` to expose `__farmGame` / `__farmScene` / `__farmBridge` on a production build. `performance.getEntriesByType("mark")` has `farm:scene-create:<surface>`, `farm:scene-ready:<surface>`, `farm:cover-lift` (and per-renderer `farm:first-sync:*` in dev).

## How to add things (the recipes)

**A new resource** (e.g. a new rock type):

1. Game layer as today: types, events, handlers under `src/features/game/` — unchanged by this migration.
2. Add a renderer in `entities/<name>/` extending `EntityRenderer` (rocks: extend the shared `RockRenderer` and supply the recovered/depleting/depleted textures + hit stages).
3. Register it in `entities/registry.ts` with its selector.
4. Add its sprites to the manifest section of `core/assets.ts` (usually just referencing the art map you created in step 1).
5. Popover/progress needs are declarative: register anchors + overlay intents; no new React needed if `TimerPopover`/`ProgressBar` suffice.

**A new collectible**: add art + metadata as today (`COLLECTIBLES_DIMENSIONS`, image map). If it's a static image, the metadata-driven `StaticCollectibleRenderer` picks it up with **zero engine code**. Animated/interactive ones get a named renderer class registered in the collectible renderer map (mirroring how `collectibles/components/` overrides work today).

**A new building**: entry in the building renderer registry (texture per construction state, click → modal type). Crafting indicator/bubble is a shared sub-object.

**A new UI popover**: build it in React as always; show it from Phaser via an overlay intent + anchor. If it's a full modal, add a `GlobalModal` type and open it through the bridge callback.

## Testing & dev workflow

- `dev/DevHarness.tsx`: a route mounting the engine on `STATIC_OFFLINE_FARM` / `DYNAMIC_OFFLINE_FARM` (`getDynamicIsland` lets us fabricate any island type × expansion count) with no auth — the primary iteration loop.
- Unit tests: renderers are testable headlessly (Phaser HEADLESS mode) — feed a slice, assert display-object inventory (`sync` is pure state→objects).
- Parity harness: screenshot the React farm and the Phaser farm on identical fixtures, pixel-diff. Run across the biome × season × expansion matrix before each phase is called done.
- Event parity: assert (via a dispatch spy) that each ported interaction emits the same event name + payload the React component emits.

## As-built summary (Phases 0–10, 2026-08-27)

The plan above held; this section records what actually exists so the doc
matches the tree. Final module map:

```
src/features/farmEngine/
  FarmPhaser.tsx            React mount: bridge wiring, Phaser.Game config,
                            HUD swap (Hud / LandscapingHud / VisitingHud),
                            FarmModals + overlay, <Outlet/> for nested routes
  bridge/                   GameBridge (dispatch/select/subscribe/ui/anchors/
                            farmModal/hover/chestReward/selectItem/navigateTo/
                            landscaping), subscriptions, anchors, useWorldAnchor
  core/                     coordinates, camera (panSuspended), rendering (DPR),
                            assets (URL-as-key + NEAREST), clock, clickable
                            (landscaping + visiting gates), depths, sounds
  components/               ProgressBarSprite, LabelSprite (nine-slice Label
                            borders), YieldFloat (lazy icon load), pixelText,
                            HelpDisc
  layers/                   Ocean, LandBase, Dirt(+dirtTiles), BackgroundIslands,
                            Clouds, WaterDecor, Boats
  entities/
    EntityRenderer.ts       selector/equals/sync/update/destroy contract
    registry.ts             the single renderer map (successor of Land.tsx)
    UpcomingExpansionRenderer.ts
    crops/CropRenderer.ts   the template every entity followed
    resources/              ResourceNodeRenderer base + Tree/Mineral(5 configs)/
                            AscensionCrystal/OilReserve/LavaPit/Boulder/
                            FruitPatch/FlowerBed/Beehive/Mushroom/Salt/
                            WaterTrap/Fisherman + lib (sheets/art anchoring)
    buildings/              BuildingRenderer + buildingArt (data tables)
    collectibles/           CollectibleRenderer + staticCollectibles (GENERATED
                            — regenerate via scripts/, see below)
    characters/             PlayerRenderer (bumpkin+farmhands via npc/NPCSprite),
                            PetRenderer (NFT + commons), BudRenderer,
                            AirdropRenderer, ClutterRenderer (visiting)
    npc/NPCSprite.ts        animation-service composited idle bumpkins
    animals/                AnimalHouseRenderer + AnimalHouseControls (the
                            in-room feeder/FeedAll/shop/upgrade controls)
  landscaping/              LandscapingController — drives the UNCHANGED
                            landscapingMachine (chrome, ghost, select/move) —
                            + SelectionControls (flip/pixel-perfect/remove
                            discs and nudge arrows, in-scene)
  overlay/                  FarmOverlay + CropsUI/ResourcesUI (popovers,
                            chest rewards), FarmModals (+Building/Character
                            modal hosts), LandscapingUI (overlap menu only)
  dev/                      DevPanel (matrix switcher), DebugGrid, parity.ts
docs/phaser-farm-migration/scripts/
  extract-collectibles.js → extract-inline.js → crosscheck.js →
  gen-static-table.js     regenerate staticCollectibles.ts from the DOM source
  parity-matrix.js        screenshot + FPS matrix (add "react" arg for the DOM
                          farm side-by-sides; localStorage phaserFarm="off"
                          picks the React farm [lib/farmRenderer])
  dispatch-parity.js      scripted interactions → recorded gameService events
                          vs expected payloads (window.__gameService dev hook)
```

Key rulings that shaped the build (each earned during a phase):

- Game-layer = Phaser, UI = React — includes progress bars, chips, +N floats,
  corner icons. React keeps only HUD, modals, hover popovers (anchored).
- The machines are never modified; the engine speaks their exact event
  payloads. Existing-item landscaping moves bypass the machine (as the DOM
  does) via `getMoveAction` dispatches.
- Overlay children must set `pointer-events-auto` (FarmOverlay's root is
  none) — otherwise clicks fall through to the canvas.
- Character sprites never take sprite-level clicks (96px frames swallow
  neighbours); tile-sized zones only.
- `game.input.pointers.forEach(reset)` on modal open/close — a swallowed
  pointerup otherwise leaves the camera panning forever. A matched CHILD ROUTE
  (marketplace, dashboards) gates input the same way; both gates feed one
  enable so neither re-enables while the other still wants it off.
- Perf checkpoint: ~120fps across the island×season×expansion matrix incl.
  42-expansion volcano (M-series, DPR 2).
- Subscribers are isolated. xstate v4's `Interpreter.update()` iterates its
  listeners in a loop that RETHROWS, so an unguarded renderer throwing inside
  `sync()` aborts every listener behind it and propagates out of
  `gameService.send()` — the farm keeps painting and panning (rendering
  doesn't read subscriptions) while nothing reacts to state again.
  `subscribeSelector` and `onGameEvent` both catch, and a failed slice is not
  committed so a renderer that recovers re-syncs.
- `nativeScale()` is for WORLD art (asset is the source of truth, the DOM's
  width only re-centres it). UI icons — label chips, +N floats, disc rows —
  must use `fitWidth()`: their layout budgets a width and the icon has to
  occupy it.
- Phaser `Shape`s (the progress-bar fills) render from `geom`/`pathData`.
  Assign via `setSize()`; setting `.width` changes the reported size and
  nothing on screen.
- Tiled ground goes into ONE RenderTexture (ocean, dirt). The camera zoom is
  fractional, so per-sprite `roundPixels` rounds neighbours independently and
  leaves hairline seams.
- Spritesheet frames touch with no padding, and Phaser rounds only a quad's
  top-left corner, so under MSAA the far edges sample the next frame (the
  thin line along an animated sprite). `core/assets.ts` re-lays every sheet
  on load with each frame padded by a 1px copy of its own edge. Do NOT inset
  UVs instead: insetting only shared edges maps a strip's first, middle and
  last frames differently, so art bobs a pixel as it cycles. Read frame
  size/count from the frame (`frame.width`, `frameTotal - 1`), never from
  the padded source image.

## Interiors plan (Phase 12+, sketch)

The interiors (`/home`, `/interior`, `/level_one`, pet house, barn, hen house,
greenhouse) remain React and are entered via `bridge.navigateTo` — the engine
tears down cleanly on route change (verified since Phase 0). Porting them
later should reuse the exact recipe that worked for the farm:

1. One scene per surface (`HomeScene` etc.) sharing `core/` + `bridge/`
   unchanged; interiors are small fixed boards, so no camera bounds work.
2. Interior collectible placement reuses `CollectibleRenderer` with a
   location-parameterised slice (`home.collectibles`,
   `interior.ground.collectibles`, ...) — the renderer already reconciles by
   id and the art tables are location-agnostic.
3. The wall/floor art + upgrade levels come from `features/home` +
   `features/interior` lib functions (import, never re-derive).
4. Landscaping inside interiors drives the same landscapingMachine with
   `location` set accordingly; `LandscapingController` needs only its
   hardcoded `"farm"` location parameterised.
5. Farm hands / buds / pet placements per location are already filtered in
   the farm renderers — the interior scenes flip the filter.
