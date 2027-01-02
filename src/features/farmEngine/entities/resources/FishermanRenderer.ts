import lightningIcon from "assets/icons/lightning.png";
import fullMoonIcon from "assets/icons/full_moon.png";
import mapIcon from "assets/icons/map.webp";
import sparkle from "assets/decorations/sparkle.gif";
import { getFishFrenzy } from "features/island/fisherman/fishFrenzy";
import {
  getWeatherOverlays,
  isWeatherOverlayActive,
} from "features/game/lib/weatherOverlays";
import { FISH, MAP_PIECE_MARVELS } from "features/game/types/fishing";
import Phaser from "phaser";
import springWharf from "assets/wharf/spring_wharf.png";
import desertWharf from "assets/wharf/desert_wharf.png";
import volcanoWharf from "assets/wharf/volcano_wharf.png";
import bubbles from "assets/decorations/water_bubbles.png";
import winterBubbles from "assets/decorations/winter_water_bubbles.png";
import frozenWharf from "assets/decorations/frozen_wharf.png";
import fishSilhouette from "assets/decorations/fish_silhouette.png";
import { SUNNYSIDE } from "assets/sunnyside";
import type { MachineState } from "features/game/lib/gameMachine";
import type {
  GameState,
  IslandType,
  TemperateSeasonName,
} from "features/game/types/game";
import { getWharfCoordinates } from "features/game/expansion/lib/constants";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";
import { getKeys } from "lib/object";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import { queueImage, runLoader } from "../../core/assets";
import { queueArt, resolveArtObject } from "../../core/animated";
import { floatBob } from "../../core/juice";
import { makeClickable } from "../../core/clickable";
import { gridToWorld } from "../../core/coordinates";
import { DEPTHS } from "../../core/depths";
import { EntityRenderer } from "../EntityRenderer";
import { queueSheet, type SheetSpec } from "./lib";
import { playActionSound } from "lib/utils/actionSounds";

/**
 * The fisherman + dock [island/fisherman/Fisherman.tsx + FishermanNPC.tsx].
 * Dock art per island with the DOM's exact offsets, bubble/fish decor, and
 * the 56-frame fishing sheet driven as a frame-range state machine
 * (idle -> casting -> waiting -> reeling -> caught). Clicks open the cast
 * modal; the reel label collects the catch, through the map puzzle when a
 * treasure map is on the line. Fish frenzy, full moon and marvel icons draw
 * independently and hide while a catch waits, which shows the "!" instead
 * [FishermanNPC.tsx:374-456].
 */

type Slice = {
  landscaping: boolean;
  fishFrenzy: boolean;
  fullMoon: boolean;
  readyMarvel: boolean;
  expansionCount: number;
  islandType: IslandType;
  season: TemperateSeasonName;
  wharf: GameState["fishing"]["wharf"];
  canFish: boolean;
};

const FISHING_SHEET: SheetSpec = {
  url: SUNNYSIDE.npcs.fishing_sheet,
  frameWidth: 58,
  frameHeight: 50,
  fps: 14,
  steps: 56,
};

type FishingState = "idle" | "casting" | "waiting" | "reeling" | "caught";

/** 1-indexed DOM frame ranges -> 0-indexed Phaser frames. */
const FRAMES: Record<
  FishingState,
  { start: number; end: number; loop: boolean }
> = {
  idle: { start: 0, end: 8, loop: true },
  casting: { start: 9, end: 23, loop: false },
  waiting: { start: 24, end: 32, loop: true },
  reeling: { start: 33, end: 45, loop: true },
  caught: { start: 46, end: 55, loop: false },
};

/** Fisherman.tsx extendedWharfPosition(): {width, top, right} in source px. */
const wharfArt = (
  island: IslandType,
  expansions: number,
): { texture: string; width: number; top: number; right: number } | null => {
  if (island === "spring") {
    if (expansions <= 10)
      return { texture: springWharf, width: 46, top: 1.52, right: 40 };
    if (expansions <= 20)
      return { texture: springWharf, width: 44.476, top: 5.71, right: 41.52 };
    return { texture: springWharf, width: 44.476, top: 1.128, right: 41.286 };
  }
  if (hasRequiredIslandExpansion(island, "volcano")) {
    // The volcano cliff sits lower than the swamp / ascension shoreline, so
    // the dock is lifted and shifted east to rest the ladder on the cliff.
    const lift = island === "volcano" ? { top: 3.4, right: 1.5 } : undefined;
    return {
      texture: volcanoWharf,
      width: 76,
      top: 24 - (lift?.top ?? 0),
      right: (expansions <= 7 ? 10.619 : 11.76) - (lift?.right ?? 0),
    };
  }
  if (island === "desert") {
    if (expansions <= 10)
      return { texture: desertWharf, width: 59.48, top: 1.9, right: 26.255 };
    if (expansions <= 20)
      return { texture: desertWharf, width: 59.48, top: 7.23, right: 26.522 };
    return { texture: desertWharf, width: 59.48, top: 1.897, right: 26.255 };
  }
  return null; // basic island: no dock art
};

/** Fisherman.tsx bubblePosition(): {right, bottom} of the bubble cluster. */
const bubbleAnchor = (
  island: IslandType,
): { right: number; bottom: number } => {
  if (island === "spring") return { right: 10, bottom: -77 };
  if (island === "desert") return { right: -4, bottom: -78 };
  if (hasRequiredIslandExpansion(island, "volcano"))
    return { right: -23, bottom: -93 };
  return { right: 32, bottom: -48 };
};

/** FishermanNPC.tsx fishermanPosition(): hitbox offset in the box. */
export const npcOffset = (island: IslandType): { x: number; y: number } => {
  if (hasRequiredIslandExpansion(island, "volcano")) return { x: 53, y: 44 };
  if (island === "desert") return { x: 34, y: 30 };
  if (island === "spring") return { x: 20, y: 29 };
  return { x: 0, y: 0 };
};

const BOX_TILES = 5; // ceil(76*PIXEL_SCALE / GRID_WIDTH_PX)

type Wharf = GameState["fishing"]["wharf"];

/** Everything the dock is built from except the wharf (the fishing state). */
const layoutKey = (slice: Slice) =>
  JSON.stringify({ ...slice, wharf: undefined });

export class FishermanRenderer extends EntityRenderer<Slice> {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private npc: Phaser.GameObjects.Sprite | undefined;
  private reelLabel: Phaser.GameObjects.Image | undefined;
  /** [FishermanNPC.tsx:432-443] the "!" shown with the reel label. */
  private reelAlert: Phaser.GameObjects.Image | undefined;
  /** Frenzy / full moon / marvel icons, hidden while a catch waits. */
  private eventIcons: Phaser.GameObjects.GameObject[] = [];
  private hit = { x: 0, y: 0 };
  /** The treasure-map sparkle [syncGlint]. */
  private glint: Phaser.GameObjects.GameObject | undefined;
  private glintDepth = 0;
  private lastSlice: Slice | undefined;
  private fishState: FishingState = "idle";
  /** The layout the current objects were built for [layoutKey]. */
  private builtKey: string | undefined;
  /**
   * The caught clip has played and the catch waits for its modal to claim
   * it: stay idle until `caught` clears [FishermanNPC.tsx onCaughtFinish].
   */
  private awaitingClaim = false;
  private cancelCaughtOpen: (() => void) | undefined;

  selector(state: MachineState): Slice {
    const game = state.context.state;
    return {
      landscaping: state.matches("landscaping"),
      ...this.timedEvents(game, Date.now()),
      readyMarvel: !!MAP_PIECE_MARVELS.find(
        (marvel) =>
          !game.farmActivity[`${marvel} Caught`] &&
          (game.farmActivity[`${marvel} Map Piece Found`] ?? 0) >= 9,
      ),
      expansionCount: game.inventory["Basic Land"]?.toNumber() ?? 3,
      islandType: game.island.type,
      season: game.season.season,
      wharf: game.fishing.wharf,
      canFish: meetsLevelRequirement(
        getAscensionLevel({
          experience: game.bumpkin?.experience ?? 0,
          ascensionLevel: game.island.ascensionLevel ?? 0,
        }),
        { ascension: 0, level: 5 },
      ),
    };
  }

  /**
   * [FishermanNPC.tsx:139-146] both follow a live clock: Full Moon is a
   * time-windowed weather overlay, and Fish Frenzy is the weather (or
   * calendar) window at `now`.
   */
  private timedEvents(game: GameState, now: number) {
    return {
      fishFrenzy: getFishFrenzy({ game, now }).isActive,
      fullMoon: isWeatherOverlayActive({
        game,
        name: "fullMoon",
        overlays: getWeatherOverlays(game),
        now,
      }),
    };
  }

  /** The 1s tick re-checks the time windows, not only state changes. */
  update(_time: number, delta: number) {
    if (!this.secondElapsed(delta)) return;
    const last = this.lastSlice;
    if (!last || last.landscaping) return;
    const events = this.timedEvents(
      this.bridge.select((state) => state.context.state),
      Date.now(),
    );
    if (
      events.fishFrenzy === last.fishFrenzy &&
      events.fullMoon === last.fullMoon
    ) {
      return;
    }
    void this.sync({ ...last, ...events });
  }

  equals = (a: Slice, b: Slice) =>
    a.landscaping === b.landscaping &&
    a.fishFrenzy === b.fishFrenzy &&
    a.fullMoon === b.fullMoon &&
    a.readyMarvel === b.readyMarvel &&
    a.expansionCount === b.expansionCount &&
    a.islandType === b.islandType &&
    a.season === b.season &&
    a.wharf === b.wharf &&
    a.canFish === b.canFish;

  async sync(slice: Slice) {
    const token = this.beginSync();
    this.lastSlice = slice;
    // [Land.tsx:1302-1334] the DOM unmounts this during landscaping.
    if (slice.landscaping) {
      this.clear();
      return;
    }
    // [FishermanNPC.tsx] one persistent component: a new wharf reference
    // (every autosave, every cast/reel) only moves the fishing animation on.
    // Rebuilding here reset the fish and cancelled the caught reveal.
    const key = layoutKey(slice);
    if (key === this.builtKey && this.objects.length > 0) {
      this.applyFishState(slice.wharf);
      this.syncGlint(slice.wharf);
      return;
    }
    [
      springWharf,
      desertWharf,
      volcanoWharf,
      bubbles,
      lightningIcon,
      fullMoonIcon,
      mapIcon,
      winterBubbles,
      frozenWharf,
      fishSilhouette,
      SUNNYSIDE.icons.fish_icon,
      SUNNYSIDE.icons.lock,
      SUNNYSIDE.icons.expression_alerted,
      SUNNYSIDE.ui.reel,
    ].forEach((url) => queueImage(this.scene, url));
    queueArt(this.scene, sparkle);
    queueSheet(this.scene, FISHING_SHEET);
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    this.clear();
    this.builtKey = key;

    const wharfGrid = getWharfCoordinates(slice.expansionCount);
    const box = gridToWorld(wharfGrid);
    const boxWidth = BOX_TILES * 16;
    // [Land.tsx] rendered after the sorted island elements.
    const depth = DEPTHS.COASTAL_CAST;

    // Dock art (right/top anchored inside the box).
    const dock = wharfArt(slice.islandType, slice.expansionCount);
    if (dock) {
      const image = this.scene.add
        .image(0, 0, dock.texture)
        .setOrigin(0, 0)
        .setDepth(depth);
      image.setScale(dock.width / image.width);
      image.setPosition(
        box.x + boxWidth - dock.right - image.displayWidth,
        box.y + dock.top,
      );
      this.objects.push(image);
    }

    // Bubble cluster (right/bottom anchored offsets from the box).
    const anchor = bubbleAnchor(slice.islandType);
    const clusterX = box.x + boxWidth - anchor.right;
    // [Fisherman.tsx] a zero-height `relative` div at the top of the box,
    // nudged by right/bottom; the bubbles hang off its bottom edge.
    const clusterY = box.y - anchor.bottom;
    if (slice.season === "winter") {
      const frozen = this.scene.add
        .image(clusterX - -13 - 57, clusterY - -12, frozenWharf)
        .setOrigin(0, 1)
        .setDepth(depth + 1);
      frozen.setScale(57 / frozen.width);
      this.objects.push(frozen);
      const winterBub = this.scene.add
        .image(clusterX - -6 - 37, clusterY - -7, winterBubbles)
        .setOrigin(0, 1)
        .setDepth(depth + 1);
      winterBub.setScale(37 / winterBub.width);
      this.pulseBubbles(winterBub);
      this.objects.push(winterBub);
    } else {
      const bub = this.scene.add
        .image(clusterX - -6 - 37, clusterY - -7, bubbles)
        .setOrigin(0, 1)
        .setDepth(depth + 1);
      bub.setScale(37 / bub.width);
      this.pulseBubbles(bub);
      this.objects.push(bub);
      const fish = this.scene.add
        .image(clusterX - 0 - 11, clusterY - -20, fishSilhouette)
        .setOrigin(0, 1)
        .setDepth(depth + 1);
      fish.setScale(11 / fish.width);
      this.swimFish(fish);
      this.objects.push(fish);
    }

    // NPC hitbox + fishing sheet.
    const offset = npcOffset(slice.islandType);
    const hitX = box.x + offset.x;
    const hitY = box.y + offset.y;
    // [FishermanNPC.tsx] HITBOX_SIZE_PX is in source px (PIXEL_SCALE * 50).
    const hitSize = 50;
    this.hit = { x: hitX, y: hitY };

    const zone = this.scene.add
      .zone(hitX, hitY, hitSize, hitSize)
      .setOrigin(0, 0)
      .setDepth(depth);
    makeClickable(this.scene, zone, () => this.onClick(), {
      glow: () => this.npc,
      // [FishermanNPC.tsx] cursor-pointer + highlight only before a cast.
      affordance: () =>
        this.bridge.select((state) => state.context.state.fishing.wharf)
          .castedAt
          ? "default"
          : "pointer",
    });
    this.objects.push(zone);

    if (slice.canFish) {
      this.npc = this.scene.add
        .sprite(hitX - 10, hitY - 14, FISHING_SHEET.url)
        .setOrigin(0, 0)
        .setDepth(depth + 2);
      this.objects.push(this.npc);

      // Event icons above the fisherman [FishermanNPC.tsx:374-416]: each
      // drawn on its own (they share a spot, in DOM order), the marvel map
      // floating. playRange hides them while a catch waits.
      const icons = [
        slice.fishFrenzy && { src: lightningIcon, width: 8, left: 5 },
        slice.fullMoon && { src: fullMoonIcon, width: 10, left: 3 },
        slice.readyMarvel && { src: mapIcon, width: 12, left: 3, float: true },
      ];
      for (const icon of icons) {
        if (!icon || !this.scene.textures.exists(icon.src)) continue;
        const image = this.scene.add
          .image(hitX + icon.left, hitY - 19, icon.src)
          .setOrigin(0, 0)
          .setDepth(depth + 3);
        image.setScale(icon.width / image.width);
        // [animate-float] ungated here, as in FishermanNPC.
        if ("float" in icon) floatBob(this.scene, image);
        this.eventIcons.push(image);
        this.objects.push(image);
      }
      this.applyFishState(slice.wharf, { fresh: true });
    } else {
      // Locked overlay [FishermanNPC.tsx].
      const fishIcon = this.scene.add
        .image(hitX + hitSize - 1 - 18, hitY + 9, SUNNYSIDE.icons.fish_icon)
        .setOrigin(0, 0)
        .setDepth(depth + 2);
      fishIcon.setScale(18 / fishIcon.width);
      const lock = this.scene.add
        .image(hitX + hitSize - 10 - 12, hitY + 7, SUNNYSIDE.icons.lock)
        .setOrigin(0, 0)
        .setDepth(depth + 3);
      lock.setScale(12 / lock.width);
      this.objects.push(fishIcon, lock);
    }

    this.glintDepth = depth + 3;
    this.syncGlint(slice.wharf);
  }

  /**
   * [FishermanNPC.tsx:418-430] the sparkle while a treasure map waits:
   * width 20 at left 26, top 16 of the hitbox, above the fisherman. Synced
   * on every wharf change, not only on a rebuild: a cast that finds a map
   * piece arrives as a wharf update.
   */
  private syncGlint(wharf: Wharf) {
    if (!wharf.maps) {
      this.glint?.destroy();
      this.glint = undefined;
      return;
    }
    if (this.glint) return;
    const glint = resolveArtObject(this.scene, undefined, sparkle);
    if (!glint) return;
    glint.setOrigin(0, 0).setPosition(this.hit.x + 26, this.hit.y + 16);
    glint.setDepth(this.glintDepth);
    glint.setScale(20 / glint.width);
    this.glint = glint;
  }

  /** Frame-range state machine [FishermanNPC.tsx FISHING_FRAMES]. */
  private applyFishState(wharf: Wharf, { fresh = false } = {}) {
    if (!this.npc) return;
    if (!wharf.caught) this.awaitingClaim = false;
    const desired: FishingState =
      wharf.caught && !this.awaitingClaim
        ? "reeling"
        : wharf.castedAt && !this.awaitingClaim
          ? "waiting"
          : "idle";

    // [FishermanNPC.tsx initialState] a fresh mount starts on the waiting
    // loop when a line is out: no cast replay on load.
    if (fresh) {
      this.playRange(desired);
      return;
    }
    // The cast and the caught clips always play out; their completion
    // re-reads the wharf.
    if (this.fishState === "casting" || this.fishState === "caught") return;
    if (desired === this.fishState) return;
    if (desired === "waiting" && this.fishState === "idle") {
      // [onIdleFinish] the cast starts when the idle loop comes round.
      this.npc.off(Phaser.Animations.Events.ANIMATION_REPEAT);
      this.npc.once(Phaser.Animations.Events.ANIMATION_REPEAT, () => {
        if (this.fishState !== "idle") return;
        this.playRange("casting");
      });
      return;
    }
    this.playRange(desired);
    if (desired === "reeling") playActionSound("fish_bite");
  }

  private currentWharf(): Wharf {
    return this.bridge.select((state) => state.context.state.fishing.wharf);
  }

  private playRange(state: FishingState, { openCaught = true } = {}) {
    if (!this.npc) return;
    this.fishState = state;
    const range = FRAMES[state];
    const key = `${FISHING_SHEET.url}-${state}`;
    if (!this.scene.anims.exists(key)) {
      this.scene.anims.create({
        key,
        frames: this.scene.anims.generateFrameNumbers(FISHING_SHEET.url, {
          start: range.start,
          end: range.end,
        }),
        frameRate: FISHING_SHEET.fps,
        repeat: range.loop ? -1 : 0,
      });
    }
    this.npc.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    this.npc.off(Phaser.Animations.Events.ANIMATION_REPEAT);
    this.npc.play(key);

    if (state === "casting") {
      playActionSound("fish_cast");
      // [onCastFinish -> waiting; the caught effect -> reeling]
      this.npc.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        const wharf = this.currentWharf();
        this.playRange(
          wharf.caught ? "reeling" : wharf.castedAt ? "waiting" : "idle",
        );
        if (wharf.caught) playActionSound("fish_bite");
      });
    }
    if (state === "caught") {
      if (openCaught) {
        // The rarest fish on the line sets the sound
        const types = getKeys(this.currentWharf().caught ?? {}).map((name) =>
          name in FISH ? FISH[name as keyof typeof FISH].type : undefined,
        );
        playActionSound(
          types.includes("marine marvel") || types.includes("chapter")
            ? "fish_catch_marvel"
            : types.includes("expert")
              ? "fish_catch_expert"
              : "fish_catch",
        );
      }
      this.npc.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        // [onCaughtFinish] caught modal + back to idle.
        this.awaitingClaim = !!this.currentWharf().caught;
        if (openCaught) this.openCaughtModal();
        this.playRange("idle");
      });
    }

    // Reel label while a catch waits [FishermanNPC.tsx:432-456], with the
    // "!" at left 7, top -15; the event icons step aside meanwhile.
    this.reelLabel?.destroy();
    this.reelLabel = undefined;
    this.reelAlert?.destroy();
    this.reelAlert = undefined;
    const reeling = state === "reeling";
    this.eventIcons.forEach((icon) =>
      (icon as Phaser.GameObjects.Image).setVisible(!reeling),
    );
    if (reeling) {
      const alert = this.scene.add
        .image(
          this.hit.x + 7,
          this.hit.y - 15,
          SUNNYSIDE.icons.expression_alerted,
        )
        .setOrigin(0, 0)
        .setDepth(this.npc.depth + 1);
      alert.setScale(4 / alert.width);
      this.reelAlert = alert;
      this.objects.push(alert);
      // Left 16, top 36 of the hitbox (not of the sheet, which sits at
      // -10, -14 from it).
      const reel = this.scene.add
        .image(this.hit.x + 16, this.hit.y + 36, SUNNYSIDE.ui.reel)
        .setOrigin(0, 0)
        .setDepth(this.npc.depth + 1);
      reel.setScale(39 / reel.width);
      // The label is the obvious thing to click — it said "Reel in" and did
      // nothing, forcing players onto the NPC's own hitbox.
      makeClickable(this.scene, reel, () => this.onClick(), {
        glow: () => this.npc,
      });
      this.reelLabel = reel;
      this.objects.push(reel);
    }
  }

  /**
   * [FishermanNPC.tsx] the caught modal is the fisherman's own, so it never
   * replaces another modal: if one was opened during the clip, the catch
   * shows once that closes.
   */
  private openCaughtModal() {
    this.cancelCaughtOpen?.();
    this.cancelCaughtOpen = undefined;
    const open = () =>
      this.bridge.farmModal.open("fisherman", { caught: true });
    if (!this.bridge.modalOpen.get()) {
      open();
      return;
    }
    const unsubscribe = this.bridge.modalOpen.subscribe((isOpen) => {
      if (isOpen) return;
      unsubscribe();
      this.cancelCaughtOpen = undefined;
      open();
    });
    this.cancelCaughtOpen = () => {
      unsubscribe();
    };
  }

  /** [FishermanNPC.tsx handleClick] */
  private onClick() {
    const slice = this.bridge.select((state) => this.selector(state));
    if (!slice.canFish) {
      this.bridge.farmModal.open("fisherman", { locked: true });
      return;
    }
    if (this.fishState === "reeling") {
      // [FishermanNPC.tsx reelIn] a treasure map on the line runs the
      // fishing puzzle first; otherwise reel straight in.
      const maps = Object.keys(slice.wharf.maps ?? {});
      if (maps.length > 0) {
        this.bridge.farmModal.open("fishingChallenge", {
          onDone: () => this.playRange("caught"),
          // [onChallengeLost] the caught modal opens at once, over the clip.
          onMissed: () => this.playRange("caught", { openCaught: false }),
        });
        return;
      }
      // Reel in: play the catch, then the caught modal claims via rod.reeled.
      this.playRange("caught");
      return;
    }
    if (slice.wharf.castedAt) return;
    this.bridge.farmModal.open("fisherman");
  }

  private clear() {
    this.builtKey = undefined;
    this.fishState = "idle";
    this.npc = undefined;
    this.reelLabel = undefined;
    this.reelAlert = undefined;
    this.eventIcons = [];
    this.glint?.destroy();
    this.glint = undefined;
    this.objects.forEach((object) => object.destroy());
    this.objects = [];
  }

  protected onDestroy() {
    this.cancelCaughtOpen?.();
    this.cancelCaughtOpen = undefined;
    this.clear();
  }

  /**
   * [styles.css .skew-animation] opacity 1 <-> 0.5 over 2s, ease-in-out,
   * alternating (starting from the end, as alternate-reverse does). The skew
   * isn't a whole-pixel transform, so only the fade is kept.
   */
  private pulseBubbles(image: Phaser.GameObjects.Image) {
    image.setAlpha(1);
    const tween = this.scene.tweens.add({
      targets: image,
      alpha: 0.5,
      duration: 2000,
      ease: "Sine.easeInOut",
      yoyo: true,
      repeat: -1,
    });
    image.once(Phaser.GameObjects.Events.DESTROY, () => tween.remove());
  }

  /**
   * [styles.css .fish-swimming / @keyframes swimming] a 10s linear loop: out
   * 50 CSS px to the right fading 0.8 -> 0.1, flip at the far end, then back
   * fading in. Position steps in whole source px.
   */
  private swimFish(fish: Phaser.GameObjects.Image) {
    const baseX = fish.x;
    const reach = 50 / PIXEL_SCALE;
    const clock = { t: 0 };
    const tween = this.scene.tweens.add({
      targets: clock,
      t: 1,
      duration: 10_000,
      ease: "Linear",
      repeat: -1,
      onUpdate: () => {
        if (!fish.active) return;
        const outbound = clock.t < 0.5;
        // 0-49% out, 49-50% the flip, 50-100% back.
        const progress = outbound
          ? Math.min(clock.t / 0.49, 1)
          : 1 - (clock.t - 0.5) / 0.5;
        fish.setX(baseX + Math.round(progress * reach));
        fish.setAlpha(0.8 - 0.7 * progress);
        fish.setFlipX(!outbound);
      },
    });
    fish.once(Phaser.GameObjects.Events.DESTROY, () => tween.remove());
  }
}
