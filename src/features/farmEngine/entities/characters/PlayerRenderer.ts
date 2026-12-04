import type Phaser from "phaser";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState, IslandType } from "features/game/types/game";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { playerModalManager } from "features/social/lib/playerModalManager";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import { queueImage, runLoader } from "../../core/assets";
import { BUILDINGS_DIMENSIONS } from "features/game/types/buildings";
import { HOME_EXTRA_OFFSETS } from "../buildings/BuildingRenderer";
import {
  gridRectToWorld,
  gridToWorld,
  WORLD_TILE,
} from "../../core/coordinates";
import { DEPTHS } from "../../core/depths";
import { makeClickable } from "../../core/clickable";
import { nativeScale } from "../../core/pixelArt";
import { fadeOpacity, pulsate } from "../../core/juice";
import { EntityRenderer } from "../EntityRenderer";
import { NPCSprite } from "../npc/NPCSprite";

/**
 * The player's placed bumpkin [island/bumpkin/PlacedBumpkin.tsx +
 * PlayerNPC.tsx] and farm hands [island/farmhand/FarmHand.tsx]. Both are
 * idle-composited bumpkins via NPCSprite (the animation service's 96×64 idle
 * sheet), 1×1 tile boxes, skipped when location === "home".
 *
 * Clicks: the bumpkin opens the BumpkinModal (feed tab); a farm hand opens
 * its equip modal — both via the farmModal bridge.
 *
 * Visiting [MapPlacement pointer-events-none]: placed characters and the
 * unplaced farm hands let clicks fall through; the unplaced bumpkin in the
 * home row (inside the visit-clickable home building) opens the host's
 * PlayerModal [PlayerNPC.tsx handleClick].
 *
 * DEFERRED: aura back/front layers (20×19 8-frame 14fps sheets); the DOM's
 * 0.78 src px bumpkin-vs-farmhand vertical delta (both use NPCSprite's
 * anchor).
 */

type Slice = {
  bumpkin: GameState["bumpkin"];
  farmHands: GameState["farmHands"];
  buildings: GameState["buildings"];
  islandType: IslandType;
  /** [PlayerNPC.tsx _showHelper] first Rhubarb Tart / Pumpkin Soup nudge. */
  showBumpkinHelper: boolean;
};

/**
 * [PlacedBumpkin.tsx] the main bumpkin renders through PlayerNPC inside a
 * `top: -24px` wrapper that the farm hands don't have; after the surrounding
 * flow compensates, the net effect measured against the DOM is the bumpkin
 * sitting 2 CSS px (0.76 source px) LOWER than a farm hand on the same row.
 */
const BUMPKIN_Y_NUDGE = 2 / PIXEL_SCALE;

/**
 * [PlacedBumpkin.tsx] PlayerNPC renders NPCPlaceable WITHOUT
 * isManuallyPlaced inside the `top: -24px` wrapper, so its auras sit at the
 * default tops (2 / 4.8) below that wrapper's top — not the placed farm
 * hand's negated ones. Relative to the bumpkin's box (the tile plus
 * BUMPKIN_Y_NUDGE).
 */
const PLACED_BUMPKIN_AURA_TOPS = {
  back: -24 / PIXEL_SCALE + 2 - BUMPKIN_Y_NUDGE,
  front: -24 / PIXEL_SCALE + 4.8 - BUMPKIN_Y_NUDGE,
};

/** [HomeBumpkins.tsx] unplaced-slot capacity per island. */
const BACKYARD_CAPACITY: Record<IslandType, number> = {
  basic: 2,
  spring: 2,
  desert: 3,
  volcano: 4,
  swamp: 4,
  spooky: 4,
  crystal: 4,
  galaxy: 4,
  marble: 4,
};

/**
 * The click box of an NPC, relative to its 1x1 grid box, in world px. It is
 * the DOM's own clickable element [NPC.tsx NPCPlaceable]: 16 wide and 32
 * tall (`width * 2`), or 16 tall when `isManuallyPlaced`. The whole box
 * clicks, transparent corners included, exactly like the div.
 *
 * An unplaced bumpkin or farm hand in the home row renders a 16x32 box.
 *
 * Exported because landscaping hit-tests these NPCs itself
 * [LandscapingController.hitTest] — normal click zones are inert in edit mode
 * — and the two must describe the same box.
 */
export const NPC_FIGURE = { above: 0, below: 16 } as const;

/**
 * A PLACED farm hand [FarmHand.tsx], and any placed NPC in landscaping
 * [MoveableComponent > NPCPlaceable isManuallyPlaced]: the 16x16 tile.
 */
export const PLACED_NPC_FIGURE = { above: 0, below: 0 } as const;

/**
 * [PlacedBumpkin.tsx] the placed bumpkin renders PlayerNPC (no
 * isManuallyPlaced, so a 16x32 box) inside a `top: -24px` wrapper.
 */
const PLACED_BUMPKIN_BOX = { above: 24 / PIXEL_SCALE, below: 16 } as const;

/**
 * [HomeBumpkins.tsx] an unplaced bumpkin or farm hand standing in front of
 * the house. In landscaping a tap on it starts placing it; the landscaping
 * controller reads this off the zone under the pointer.
 */
export type HomeRowSelect =
  | { name: "Bumpkin" }
  | { name: "FarmHand"; id: string };
export const HOME_ROW_SELECT_KEY = "landscapingSelect";

type Entry = {
  sprite: NPCSprite;
  helper?: Phaser.GameObjects.Image;
  helperTween?: Phaser.Tweens.Tween;
  /**
   * The DOM's clickable surface is the 16-wide NPC box (the sheet frame is
   * 96px wide and mostly transparent — sprite-level clicks would swallow
   * neighbours' clicks), so the click zone is separate.
   */
  zone: Phaser.GameObjects.Zone;
  /** Recreate when this changes (position/equipment/flip). */
  signature: string;
  /** The grid tile's top, in world px. */
  tileY: number;
  /** The outfit the sprite was built for. */
  partsKey: string;
};

export class PlayerRenderer extends EntityRenderer<Slice> {
  private entries = new Map<string, Entry>();
  private lastSlice: Slice | undefined;
  /**
   * [PlacedBumpkin.tsx] heart over the PLACED bumpkin for 3s after
   * recipes.collected (by the house it is drawn by BuildingRenderer).
   */
  private heart?: Phaser.GameObjects.Image;
  private heartTween?: Phaser.Tweens.Tween;
  /** Pending hide; defined exactly while the heart is due to be shown. */
  private heartHide?: Phaser.Time.TimerEvent;
  private unsubscribeEvents: (() => void) | undefined;

  mount() {
    super.mount();
    this.unsubscribeEvents = this.bridge.onGameEvent((event) => {
      if (event.type !== "recipes.collected") return;
      this.heartHide?.remove();
      this.heartHide = this.scene.time.delayedCall(3000, () => {
        this.heartHide = undefined;
        this.syncHeart();
      });
      this.syncHeart();
    });
  }

  /**
   * Draw, move or drop the collect heart: width 10, top -8, left 3 of the
   * DOM's `top: -24px` wrapper around the placed bumpkin; not shown while
   * landscaping (the DOM renders the moveable branch, which has no heart).
   */
  private syncHeart() {
    const entry = this.entries.get("bumpkin");
    const show =
      !!this.heartHide &&
      !!entry &&
      !this.bridge.select((state) => state.matches("landscaping")) &&
      this.scene.textures.exists(SUNNYSIDE.icons.heart);
    if (!show || !entry) {
      // [PlacedBumpkin.tsx] opacity 0 with transition-opacity: fade out.
      const heart = this.heart;
      const float = this.heartTween;
      this.heart = undefined;
      this.heartTween = undefined;
      if (heart) {
        fadeOpacity(this.scene, heart, 0, () => {
          float?.remove();
          heart.destroy();
        });
      }
      return;
    }
    const tileY = entry.tileY;
    const y = tileY - 24 / PIXEL_SCALE - 8;
    if (!this.heart) {
      this.heart = this.scene.add
        .image(0, 0, SUNNYSIDE.icons.heart)
        .setOrigin(0, 0)
        .setAlpha(0);
      fadeOpacity(this.scene, this.heart, 1);
    }
    const x = entry.zone.x + 3 + nativeScale(this.heart, 10);
    // Just in front of the bumpkin's row, as before the zone was trimmed.
    this.heart.setDepth(DEPTHS.ENTITY_BASE + tileY - 14);
    // Already floating at this spot (the tween owns y, so compare the rest y).
    if (this.heart.x === x && this.heart.getData("restY") === y) return;
    this.heartTween?.remove();
    this.heartTween = undefined;
    this.heart.setPosition(x, y).setData("restY", y);
    // [animate-float] 0 -> 6 CSS px -> 0 over 3s, ease-in-out.
    if (this.bridge.ui.get().showAnimations) {
      this.heartTween = this.scene.tweens.add({
        targets: this.heart,
        y: y + 6 / PIXEL_SCALE,
        duration: 1500,
        ease: "Sine.easeInOut",
        yoyo: true,
        repeat: -1,
      });
    }
  }

  selector(state: MachineState): Slice {
    const game = state.context.state;
    return {
      bumpkin: game.bumpkin,
      farmHands: game.farmHands,
      buildings: game.buildings,
      islandType: game.island.type,
      showBumpkinHelper:
        (game.bumpkin?.experience === 0 &&
          !!game.inventory["Rhubarb Tart"]?.gte(1)) ||
        (!meetsLevelRequirement(
          getAscensionLevel({
            experience: game.bumpkin?.experience ?? 0,
            ascensionLevel: game.island.ascensionLevel ?? 0,
          }),
          { ascension: 0, level: 4 },
        ) &&
          !!game.inventory["Pumpkin Soup"]?.gte(1)),
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.bumpkin === b.bumpkin &&
    a.farmHands === b.farmHands &&
    a.buildings === b.buildings &&
    a.islandType === b.islandType &&
    a.showBumpkinHelper === b.showBumpkinHelper;

  sync(slice: Slice) {
    const wanted = new Map<
      string,
      {
        parts: GameState["bumpkin"]["equipped"];
        world: { x: number; y: number };
        flipped: boolean;
        helper?: boolean;
        onClick: () => void;
        /** [HomeBumpkins.tsx] what a landscaping tap starts placing. */
        landscapingSelect?: HomeRowSelect;
        /** [NPC.tsx isManuallyPlaced] placed on the farm by the player. */
        manuallyPlaced?: boolean;
        /** [MapPlacement enableOnVisitClick] clickable while visiting. */
        visitClickable?: boolean;
      }
    >();
    this.lastSlice = slice;

    // [PlayerNPC.tsx showHelper] the click helper always renders in the DOM.
    // When its texture isn't loaded yet, load it and re-sync — the helper's
    // presence is part of the signature, so the entry is rebuilt with it.
    if (
      slice.showBumpkinHelper &&
      !this.scene.textures.exists(SUNNYSIDE.icons.click_icon)
    ) {
      queueImage(this.scene, SUNNYSIDE.icons.click_icon);
      void runLoader(this.scene).then(() => {
        if (this.destroyed || this.lastSlice !== slice) return;
        if (!this.scene.textures.exists(SUNNYSIDE.icons.click_icon)) return;
        void this.sync(slice);
      });
    }

    const bumpkin = slice.bumpkin;
    const onThisSurface = (location?: string) =>
      // [Land.tsx] the farm draws only characters placed ON the farm — one
      // standing on an interior floor belongs to that surface.
      this.scene.location === "farm"
        ? (location ?? "farm") === "farm"
        : location === this.scene.location;

    if (bumpkin?.coordinates && onThisSurface(bumpkin.location)) {
      const bumpkinWorld = gridToWorld(bumpkin.coordinates);
      wanted.set("bumpkin", {
        parts: bumpkin.equipped,
        world: { x: bumpkinWorld.x, y: bumpkinWorld.y + BUMPKIN_Y_NUDGE },
        flipped: !!bumpkin.flipped,
        helper: slice.showBumpkinHelper,
        onClick: () => this.onBumpkinClick(),
        manuallyPlaced: true,
      });
    }
    for (const [id, hand] of Object.entries(slice.farmHands.bumpkins ?? {})) {
      if (!hand.coordinates || !onThisSurface(hand.location)) continue;
      wanted.set(`hand#${id}`, {
        parts: hand.equipped,
        world: gridToWorld(hand.coordinates),
        flipped: !!hand.flipped,
        onClick: () => this.bridge.farmModal.open("farmHandEquip", { id }),
        manuallyPlaced: true,
      });
    }

    // [HomeBumpkins.tsx] the unplaced bumpkin + farm hands lined up in front
    // of the home building (16px slots + mr-1 gap; capacity-capped per
    // island). The DOM row is a zero-height div `bottomUp` above the box
    // bottom and the NPC boxes hang BELOW it, so that line is their TOP.
    const homeName =
      this.scene.location !== "farm"
        ? undefined
        : (
            Object.keys(
              HOME_EXTRA_OFFSETS,
            ) as (keyof typeof HOME_EXTRA_OFFSETS)[]
          ).find((name) =>
            (slice.buildings[name] ?? []).some((item) => item.coordinates),
          );
    if (homeName) {
      const item = (slice.buildings[homeName] ?? []).find(
        (placed) => placed.coordinates,
      )!;
      const box = gridRectToWorld(
        item.coordinates!,
        BUILDINGS_DIMENSIONS[homeName],
      );
      const offsets = HOME_EXTRA_OFFSETS[homeName];
      const rowTop = box.y + box.height - offsets.row.bottomUp;
      let slotX = box.x + offsets.row.left;
      const advance = () => {
        const x = slotX;
        slotX += 16 + 1.5; // GRID_WIDTH_PX slot + mr-1
        return x;
      };

      if (bumpkin && !bumpkin.coordinates) {
        wanted.set("home-bumpkin", {
          parts: bumpkin.equipped,
          world: { x: advance(), y: rowTop },
          flipped: false,
          // [HomeBumpkins.tsx] the row renders PlayerNPC, helper included.
          helper: slice.showBumpkinHelper,
          // [HomeBumpkins.tsx PlayerNPC handleClick] the feed modal at home,
          // the host's PlayerModal on a visit (the home building is
          // visit-clickable and this row sits inside it).
          onClick: () => this.onBumpkinClick(),
          landscapingSelect: { name: "Bumpkin" },
          visitClickable: true,
        });
      }
      Object.entries(slice.farmHands.bumpkins ?? {})
        .filter(([, hand]) => !hand.coordinates)
        .slice(0, BACKYARD_CAPACITY[slice.islandType])
        .forEach(([id, hand]) => {
          wanted.set(`home-hand#${id}`, {
            parts: hand.equipped,
            world: { x: advance(), y: rowTop },
            flipped: false,
            onClick: () => this.bridge.farmModal.open("farmHandEquip", { id }),
            landscapingSelect: { name: "FarmHand", id },
          });
        });
    }

    for (const [key, entry] of this.entries) {
      if (wanted.has(key)) continue;
      entry.sprite.destroy();
      entry.zone.destroy();
      entry.helperTween?.remove();
      entry.helper?.destroy();
      this.entries.delete(key);
    }

    for (const [key, config] of wanted) {
      const world = config.world;
      const helperReady =
        !!config.helper &&
        this.scene.textures.exists(SUNNYSIDE.icons.click_icon);
      const signature = `${JSON.stringify(config.parts)}|${world.x},${world.y}|${config.flipped}|${!!config.helper}|${helperReady}|${JSON.stringify(config.landscapingSelect)}|${!!config.manuallyPlaced}|${!!config.visitClickable}`;
      const existing = this.entries.get(key);
      // [NPC.tsx] the DOM keeps the old outfit's <img> until the new one has
      // loaded; destroying it first left the NPC missing while the animation
      // service composed the new sheet.
      let outgoing: NPCSprite | undefined;
      if (existing) {
        if (existing.signature === signature) continue;
        if (existing.partsKey !== JSON.stringify(config.parts)) {
          outgoing = existing.sprite;
        } else {
          existing.sprite.destroy();
        }
        existing.zone.destroy();
        existing.helperTween?.remove();
        existing.helper?.destroy();
        this.entries.delete(key);
      }
      const sprite = new NPCSprite(this.scene, {
        parts: config.parts,
        x: world.x,
        y: world.y,
        flipX: config.flipped,
        depth: DEPTHS.ENTITY_BASE + world.y,
        manuallyPlaced: config.manuallyPlaced,
        auraTops: key === "bumpkin" ? PLACED_BUMPKIN_AURA_TOPS : undefined,
      });
      void sprite.create().finally(() => outgoing?.destroy());
      // The DOM's clickable box (see NPC_FIGURE), from the tile's top.
      const tileY = key === "bumpkin" ? world.y - BUMPKIN_Y_NUDGE : world.y;
      const figure =
        key === "bumpkin"
          ? PLACED_BUMPKIN_BOX
          : config.manuallyPlaced
            ? PLACED_NPC_FIGURE
            : NPC_FIGURE;
      const zone = this.scene.add
        .zone(
          world.x,
          tileY - figure.above,
          WORLD_TILE,
          figure.above + WORLD_TILE + figure.below,
        )
        .setOrigin(0, 0)
        .setDepth(DEPTHS.ENTITY_BASE + world.y);
      makeClickable(this.scene, zone, config.onClick, {
        glow: () => sprite.body(),
        visitClickable: config.visitClickable,
      });
      if (config.landscapingSelect) {
        zone.setData(HOME_ROW_SELECT_KEY, config.landscapingSelect);
      }
      const entry: Entry = {
        sprite,
        zone,
        signature,
        tileY,
        partsKey: JSON.stringify(config.parts),
      };
      // [PlayerNPC.tsx showHelper] pulsating click icon (18px, right -8,
      // top 20 of the NPC box).
      if (config.helper) {
        if (helperReady) {
          // [PlacedBumpkin.tsx] PlayerNPC sits in a `top: -24px` wrapper.
          const helperTop = config.manuallyPlaced
            ? world.y - BUMPKIN_Y_NUDGE - 24 / PIXEL_SCALE
            : world.y;
          // [animate-pulsate] scales about the icon's centre, so the icon
          // is placed by its centre: 18 wide, right -8, top 20.
          const helper = this.scene.add
            .image(0, 0, SUNNYSIDE.icons.click_icon)
            .setOrigin(0.5, 0.5)
            .setDepth(DEPTHS.ENTITY_BASE + world.y + 2);
          helper.setScale(18 / helper.width);
          helper.setPosition(
            world.x + 16 + 8 - 18 + 9,
            helperTop + 20 + helper.displayHeight / 2,
          );
          makeClickable(this.scene, helper, config.onClick, {
            glow: () => sprite.body(),
            visitClickable: config.visitClickable,
          });
          // [PlayerNPC.tsx:80] animate-pulsate, ungated.
          entry.helperTween = pulsate(this.scene, helper);
          entry.helper = helper;
        }
      }
      this.entries.set(key, entry);
    }

    // Follow the bumpkin if it moved (or was lifted) mid-heart.
    queueImage(this.scene, SUNNYSIDE.icons.heart);
    if (this.heartHide) this.syncHeart();
  }

  /**
   * [PlayerNPC.tsx handleClick] on your own farm the bumpkin opens the feed
   * modal; while visiting it opens the visited player's social profile
   * through the global playerModalManager.
   */
  private onBumpkinClick() {
    const machine = this.bridge.select((state) => state);
    if (machine.context.visitorId === undefined) {
      this.bridge.farmModal.open("bumpkinPlayer");
      return;
    }
    const game = machine.context.state;
    playerModalManager.open({
      farmId: machine.context.farmId,
      username: game.username ?? "",
      clothing: game.bumpkin?.equipped,
      experience: game.bumpkin?.experience ?? 0,
      ascensionLevel: game.island.ascensionLevel ?? 0,
      faction: game.faction?.name,
    });
  }

  protected onDestroy() {
    this.lastSlice = undefined;
    this.unsubscribeEvents?.();
    this.unsubscribeEvents = undefined;
    this.heartHide?.remove();
    this.heartHide = undefined;
    this.heartTween?.remove();
    this.heart?.destroy();
    this.heart = undefined;
    this.entries.forEach((entry) => {
      entry.sprite.destroy();
      entry.zone.destroy();
      entry.helperTween?.remove();
      entry.helper?.destroy();
    });
    this.entries.clear();
  }
}
