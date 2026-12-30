import Phaser from "phaser";
import { SUNNYSIDE } from "assets/sunnyside";
import cabinetArt from "assets/terrarium/cabinet.png";
import incubatorSlotArt from "assets/terrarium/incubator_slot.png";
import {
  LabelBadge,
  type LabelBadgeType,
} from "features/farmEngine/components/LabelBadge";
import { addNineSlice } from "features/farmEngine/components/nineSlice";
import { pixelText } from "features/farmEngine/components/pixelText";
import { queueImage, runLoader } from "features/farmEngine/core/assets";
import {
  grayscaleTexture,
  outlinedTexture,
} from "features/farmEngine/core/pixelArt";
import { DPR } from "features/farmEngine/core/rendering";
import { uiFontFamily, uiFontPx } from "features/farmEngine/core/uiFont";
import { setOverlayTappable } from "features/farmEngine/eventBanners/bannerOverlay";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type {
  HatchedDragonling,
  IncubatingDragonling,
} from "features/game/types/dragonlings";
import { EGG_TIER_DETAILS } from "features/game/types/eggTierDetails";
import { EGG_TIERS, type EggTier } from "features/game/types/expeditionItems";
import {
  getTerrariumIncubatorSlots,
  TERRARIUM_LEVELS,
} from "features/game/types/terrariumLevels";
import { translate } from "lib/i18n/translate";
import { secondsToString } from "lib/utils/time";
import {
  type Dragged,
  type DropRefusal,
  getDropRefusal,
} from "./lib/dropRefusal";
import { EGG_TIER_LABELS } from "./lib/eggTierLabels";
import {
  getPlaceRefusal,
  type PlaceRefusal,
  type TerrariumRoom,
} from "./lib/incubationRefusal";
import { getDragonlingArt } from "./lib/mockTerrarium";

export type TerrariumOptions = {
  /** In the order they fill the places. Any past the open ones are left out. */
  dragonlings: HatchedDragonling[];
  /** In the dome, from the left. Any past the open places are left out. */
  incubating: IncubatingDragonling[];
  eggs: Record<EggTier, number>;
  used: number;
  capacity: number;
  /** Places in the dome that the level has opened. */
  incubatorSlots: number;
  canUpgrade: boolean;
  /**
   * On for a visitor, who can only look: no drags, no row of unstarted Eggs,
   * no starting an Egg and no upgrade. Anything new that changes the farm
   * checks this first.
   */
  isReadOnly: boolean;
  onUpgrade: () => void;
  /** Dropped on a Dragonling that can take it [dropRefusal.ts]. */
  onDrop: (dragged: Dragged, receiver: HatchedDragonling) => void;
  /** An open, empty place in the dome was tapped, or had an Egg put in it. */
  onIncubate: (tier?: EggTier) => void;
  onClosing: () => void;
  onClosed: () => void;
};

type Area = { x: number; y: number; width: number; height: number };

/** Everything from here to DRAGONLING is in art px on cabinet.png. */
const CABINET = { width: 61, height: 67 };

const INCUBATOR_SLOT = { width: 16, height: 2 };

/** The two halves of the dome, each with its slot in it. */
const DOME_PLACES: (Area & { slot: { x: number; y: number } })[] = [
  { x: 7, y: 4, width: 23, height: 26, slot: { x: 13, y: 19 } },
  { x: 31, y: 4, width: 23, height: 26, slot: { x: 32, y: 19 } },
];
/** The rows of the dome that are greyed out where it is locked. */
const DOME_FLOOR = { y: 13, height: 11 };
/** An Egg in the dome: the most it can take up, and how far below it its label is. */
const DOME_EGG = { size: 13, labelGap: 3 };

/**
 * Somewhere a Dragonling can be. `floor` is the row its feet stand on, from
 * the place's top.
 */
type Place = Area & { floor: number };

const CELL_ROWS = [
  { y: 32, height: 14, floor: 13 },
  { y: 46, height: 16, floor: 13 },
];

/** Left to right, then top to bottom. */
const CELLS: Place[] = CELL_ROWS.flatMap((row) =>
  [5, 22, 39].map((x) => ({ x, width: 17, ...row })),
);

const DRAGONLING = { width: 14, height: 11 };

/** Art px, at PIXEL_SCALE CSS px each: the cabinet is twice the usual size. */
const CABINET_SCALE = 2;
const CLOSE_SIZE = 11;
/** upgrade_disc.webp, at the size the other buildings show it. */
const UPGRADE = { width: 18, height: 21 };
const LABEL_GAP = 3;

/** An Egg tier's slot, in the look of the React `Box` [Box.tsx]. */
const EGG_BOX = { size: 18, icon: 14, border: 2, color: 0xb96f50 };
/** How far the count hangs over the box's corner. */
const EGG_COUNT_OVERHANG = 5;
const EGG_LABEL_HEIGHT = 7;
const EGG_ROW_HEIGHT = EGG_COUNT_OVERHANG + EGG_BOX.size + 1 + EGG_LABEL_HEIGHT;

/** [Box.tsx] The corners that frame what is selected. */
const SELECT_CORNERS = [
  { art: SUNNYSIDE.ui.selectBoxTL, x: 0, y: 0 },
  { art: SUNNYSIDE.ui.selectBoxTR, x: 1, y: 0 },
  { art: SUNNYSIDE.ui.selectBoxBL, x: 0, y: 1 },
  { art: SUNNYSIDE.ui.selectBoxBR, x: 1, y: 1 },
];
const SELECT_CORNER_SIZE = 8;

/** How far a press can wander, in CSS px, and still be a tap. */
const TAP_SLOP = 8;
/** Clear space between a finger's tip and what it is dragging, in CSS px. */
const FINGER_GAP = 24;
/** What can't take the drop, and the place something was picked up from. */
const DIMMED_ALPHA = 0.35;
const RETURN_MS = 150;
const MESSAGE_MS = 3000;

/** Space kept clear around it all, in CSS px. */
const SCREEN_MARGIN = 8;
/** The HUD's buttons down each side of the screen, in CSS px. */
const HUD_COLUMN = 72;

/** The dark screen behind it, as behind the other popups [Modal.tsx]. */
const SHADE_ALPHA = 0.5;
const POP_IN_MS = 220;
const POP_OUT_MS = 100;
/** The size it pops up from and back down to, of its full size. */
const POP_FROM = 0.7;

/** A Dragonling, or a tier of Eggs, where it is shown in the popup. */
type Item = {
  dragged: Dragged;
  /** What can be pressed, and dropped on, in art px from the popup's centre. */
  area: Area;
  sprite: Phaser.GameObjects.Image;
  art: string;
  scale: number;
};

type PopupPart = Phaser.GameObjects.GameObject &
  Phaser.GameObjects.Components.Transform;

/** Half of the dome, where it is shown in the popup. */
type DomePlace = {
  /** Counted from the left. */
  index: number;
  /** As an item's. */
  area: Area;
  /** The Egg in it, or its slot. */
  sprite: Phaser.GameObjects.Image;
  art: string;
  scale: number;
};

/** An Egg's time left, or that it is ready. Drawn again when that changes. */
type Timer = {
  readyAt: number;
  /** The most its label can take up beside another one. */
  maxWidth: number;
  label: Phaser.GameObjects.Container;
  text: string | undefined;
};

/** Where something can be dropped. */
type Target =
  | { type: "dragonling"; dragonling: HatchedDragonling }
  | { type: "place"; index: number };

/** From a finger or button going down until it is let go. */
type Press = {
  pointer: Phaser.Input.Pointer;
  target: Phaser.GameObjects.GameObject;
  /** Where it began, in the canvas's px. */
  x: number;
  y: number;
  onTap: () => void;
  /** What it picks up once it moves. */
  dragged: Dragged | undefined;
};

/**
 * The Terrarium up close: the cabinet itself, popped up over the darkened farm
 * with no panel around it. Drawn in Phaser on the canvas over the HUD
 * [bannerOverlay.ts] so that what is in it can be dragged and animated.
 * TerrariumOverlay.tsx puts it on and takes it off.
 */
export class TerrariumScene extends Phaser.Scene {
  /** Undefined until Phaser starts the scene. */
  private shade: Phaser.GameObjects.Rectangle | undefined;
  /** All but the shade, in art px around its centre. Rebuilt on a resize. */
  private popup: Phaser.GameObjects.Container | undefined;
  private closing = false;

  private items: Item[] = [];
  private domePlaces: DomePlace[] = [];
  private timers: Timer[] = [];
  /** The space labels, or a message in their place. */
  private status: Phaser.GameObjects.Container | undefined;
  private message: { text: string; type: LabelBadgeType } | undefined;
  private messageTimer: Phaser.Time.TimerEvent | undefined;
  private selectBox: Phaser.GameObjects.Container | undefined;
  /** The id of the Dragonling last tapped. */
  private selected: string | undefined;

  private press: Press | undefined;
  /**
   * What is off its place: following the pointer while there is a press, and
   * on its way back when there is none.
   */
  private held:
    | { dragged: Dragged; ghost: Phaser.GameObjects.Image }
    | undefined;

  constructor(
    key: string,
    private options: TerrariumOptions,
  ) {
    super({ key });
  }

  create() {
    // Closed before Phaser had started it.
    if (this.closing) return;

    // Laid out in CSS px, drawn at the canvas's resolution.
    this.cameras.main.setOrigin(0, 0).setZoom(DPR);
    // The canvas was hidden until now, so its place on the page is unknown.
    this.scale.refresh();
    setOverlayTappable(this, true);

    // A tap anywhere else closes it. Bigger than any screen, so a resize or a
    // turned phone stays covered.
    const shade = this.add
      .rectangle(0, 0, 10000, 10000, 0x000000)
      .setOrigin(0, 0)
      .setAlpha(0)
      .setInteractive();
    this.shade = shade;
    this.pressable(shade, () => this.close());
    this.tweens.add({
      targets: shade,
      alpha: SHADE_ALPHA,
      duration: POP_IN_MS,
    });

    this.input.on(
      Phaser.Input.Events.POINTER_MOVE,
      (pointer: Phaser.Input.Pointer) => this.onMove(pointer),
    );
    this.input.on(
      Phaser.Input.Events.POINTER_UP,
      (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) =>
        this.onRelease(pointer, over),
    );
    // Let go outside the window.
    this.input.on(
      Phaser.Input.Events.POINTER_UP_OUTSIDE,
      (pointer: Phaser.Input.Pointer) => {
        if (this.press?.pointer === pointer) this.cancelPress();
      },
    );

    this.scale.on(Phaser.Scale.Events.RESIZE, this.redraw, this);
    // Removing a running scene destroys it without a SHUTDOWN.
    this.events.once(Phaser.Scenes.Events.DESTROY, () =>
      this.scale.off(Phaser.Scale.Events.RESIZE, this.redraw, this),
    );

    this.begin().catch((error) => {
      // oxlint-disable-next-line no-console
      console.error("[terrarium] failed to open", error);
      this.close();
    });
  }

  update() {
    if (!this.closing) this.drawTimers();
  }

  private async begin() {
    LabelBadge.queueAssets(this);
    [
      SUNNYSIDE.icons.close,
      SUNNYSIDE.icons.upgrade_disc,
      cabinetArt,
      incubatorSlotArt,
      SUNNYSIDE.ui.darkBorder,
      ...SELECT_CORNERS.map(({ art }) => art),
      ...EGG_TIERS.map((tier) => EGG_TIER_DETAILS[tier].image),
      ...this.options.dragonlings.map(getDragonlingArt),
    ].forEach((url) => queueImage(this, url));
    await runLoader(this);
    if (this.closing || !this.sys.isActive()) return;

    const popup = this.build();
    const { scale } = popup;
    popup.setAlpha(0).setScale(scale * POP_FROM);
    this.tweens.add({
      targets: popup,
      alpha: { value: 1, ease: "Linear" },
      scale,
      duration: POP_IN_MS,
      ease: "Back.out",
    });
  }

  /** Pop back down, then let the host take the scene off. */
  close() {
    if (this.closing) return;
    this.closing = true;
    this.press = undefined;
    this.held?.ghost.destroy();
    this.held = undefined;
    this.options.onClosing();
    if (!this.shade) {
      // Not started yet, so there is nothing to fade out.
      this.options.onClosed();
      return;
    }
    // It keeps taking taps while it fades, so none reach a banner below it.
    this.tweens.killAll();
    if (this.popup) {
      this.tweens.add({
        targets: this.popup,
        alpha: 0,
        scale: this.popup.scale * POP_FROM,
        duration: POP_OUT_MS,
      });
    }
    this.tweens.add({
      targets: this.shade,
      alpha: 0,
      duration: POP_OUT_MS,
      onComplete: () => this.options.onClosed(),
    });
  }

  /** Change what it shows while it is up. */
  show(
    change: Pick<
      TerrariumOptions,
      | "dragonlings"
      | "incubating"
      | "eggs"
      | "used"
      | "capacity"
      | "incubatorSlots"
      | "canUpgrade"
    >,
  ) {
    this.options = { ...this.options, ...change };
    this.redraw();
  }

  /** Put a short line where the space labels are, for a moment. */
  say(text: string, type: LabelBadgeType) {
    this.message = { text, type };
    this.messageTimer?.remove();
    this.messageTimer = this.time.delayedCall(MESSAGE_MS, () =>
      this.clearMessage(),
    );
    this.drawStatus();
  }

  private clearMessage() {
    if (!this.message) return;
    this.message = undefined;
    this.drawStatus();
  }

  private redraw() {
    if (!this.popup || this.closing) return;
    this.tweens.killTweensOf(this.popup);
    this.popup.destroy();
    this.build();

    // A drag carries on over a redraw, unless what is dragged has gone.
    const isStillHere = this.held && this.findItem(this.held.dragged);
    if (this.press && isStillHere) {
      this.drag(this.press);
      return;
    }
    if (this.held) this.press = undefined;
    this.putDown();
  }

  private build() {
    this.items = [];
    this.domePlaces = [];
    this.timers = [];
    this.status = undefined;
    this.selectBox = undefined;
    // The loader settles on a failed image too.
    this.popup = this.textures.exists(cabinetArt)
      ? this.buildCabinet()
      : this.buildError();
    return this.popup;
  }

  /** In place of a cabinet that did not load. A tap anywhere closes it. */
  private buildError() {
    const { container, width, height } = new LabelBadge(this, {
      x: 0,
      y: 0,
      text: translate("error.connection.title"),
      type: "danger",
      depth: 0,
    });
    container.setPosition(-width / 2, -height / 2);
    return this.add
      .container(
        Math.round(this.scale.width / DPR / 2),
        Math.round(this.scale.height / DPR / 2),
        [container],
      )
      .setScale(PIXEL_SCALE);
  }

  private buildCabinet() {
    const screen = {
      width: this.scale.width / DPR,
      height: this.scale.height / DPR,
    };
    const width = Math.min(
      CABINET.width * CABINET_SCALE,
      (screen.width - SCREEN_MARGIN * 2) / PIXEL_SCALE,
    );
    const cabinetScale = width / CABINET.width;

    this.status = this.add.container(width / 2, 0);
    const top = this.drawStatus() + LABEL_GAP;
    const { isReadOnly } = this.options;
    const eggsTop = top + CABINET.height * cabinetScale + LABEL_GAP;
    // The Eggs are there to be started or fed, so only where that can be done.
    const bottom = isReadOnly ? eggsTop - LABEL_GAP : eggsTop + EGG_ROW_HEIGHT;

    // In the empty corner beside the cabinet's dome. On a phone that corner is
    // over the HUD's buttons, so there it goes under it all instead.
    const closeBelow =
      (screen.width - width * PIXEL_SCALE) / 2 < HUD_COLUMN &&
      screen.width < screen.height;
    const close = closeBelow
      ? { x: (width - CLOSE_SIZE) / 2, y: bottom + LABEL_GAP }
      : { x: width - CLOSE_SIZE, y: top };
    const upgrade = this.upgradeButton();
    if (closeBelow && upgrade) {
      // Side by side, with the shorter X level with the disc's middle.
      const left = (width - UPGRADE.width - LABEL_GAP * 2 - CLOSE_SIZE) / 2;
      upgrade.setPosition(left, bottom + LABEL_GAP);
      close.x = left + UPGRADE.width + LABEL_GAP * 2;
      close.y += (UPGRADE.height - CLOSE_SIZE) / 2;
    } else {
      upgrade?.setPosition(0, top);
    }
    const height = closeBelow
      ? bottom + LABEL_GAP + (upgrade ? UPGRADE.height : CLOSE_SIZE)
      : bottom;

    // Taps on the popup itself must not reach the shade, which closes it.
    const ground = this.add
      .zone(0, 0, width, height)
      .setOrigin(0, 0)
      .setInteractive();

    this.selectBox = this.add.container(0, 0);
    const parts = [
      ground,
      this.status,
      this.cabinet().setScale(cabinetScale).setPosition(0, top),
      ...this.dome(top, cabinetScale),
      ...this.dragonlings(top, cabinetScale),
      ...(isReadOnly ? [] : this.eggRow(eggsTop, width)),
      this.selectBox,
      this.closeButton().setPosition(close.x, close.y),
      ...(upgrade ? [upgrade] : []),
    ];
    parts.forEach((part) => {
      part.x -= width / 2;
      part.y -= height / 2;
    });
    [...this.items, ...this.domePlaces].forEach(({ area }) => {
      area.x -= width / 2;
      area.y -= height / 2;
    });
    this.selectBox.setPosition(0, 0);

    // A short screen (a phone on its side) shrinks it all to fit.
    const scale = Math.min(
      PIXEL_SCALE,
      (screen.height - SCREEN_MARGIN * 2) / height,
    );
    return this.add
      .container(
        Math.round(screen.width / 2),
        Math.round(screen.height / 2),
        parts,
      )
      .setScale(scale);
  }

  /**
   * The space labels, side by side or stacked where they don't fit, or a
   * message in their place. Returns the labels' height, which never changes
   * with the message.
   */
  private drawStatus(): number {
    const { status, message } = this;
    if (!status || this.closing) return 0;
    status.removeAll(true);

    const { used, capacity } = this.options;
    const badges = [
      translate("terrarium.spaceUsed", { used, capacity }),
      translate("terrarium.spaceFree", { free: capacity - used }),
    ].map((text) => new LabelBadge(this, { x: 0, y: 0, text, depth: 0 }));

    const widthOf = (row: LabelBadge[]) =>
      row.reduce(
        (sum, badge) => sum + badge.width,
        LABEL_GAP * (row.length - 1),
      );
    const roomFor = (this.scale.width / DPR - SCREEN_MARGIN * 2) / PIXEL_SCALE;
    const rows =
      widthOf(badges) <= Math.min(roomFor, CABINET.width * CABINET_SCALE)
        ? [badges]
        : badges.map((badge) => [badge]);

    let y = 0;
    rows.forEach((row) => {
      let x = -Math.round(widthOf(row) / 2);
      row.forEach((badge) => {
        badge.setPosition(x, y);
        x += badge.width + LABEL_GAP;
      });
      y += row[0].height + LABEL_GAP;
    });
    const height = y - LABEL_GAP;

    status.add(badges.map(({ container }) => container));
    if (message) {
      badges.forEach(({ container }) => container.setVisible(false));
      const badge = new LabelBadge(this, { x: 0, y: 0, depth: 0, ...message });
      const fit = Math.min(1, roomFor / badge.width);
      badge.container.setScale(fit);
      badge.setPosition(
        (-badge.width * fit) / 2,
        (height - badge.height * fit) / 2,
      );
      status.add(badge.container);
    }
    return height;
  }

  private closeButton() {
    const button = this.add
      .image(0, 0, SUNNYSIDE.icons.close)
      .setOrigin(0, 0)
      .setInteractive({ cursor: "pointer" });
    button.setScale(CLOSE_SIZE / button.width);
    this.pressable(button, () => this.close());
    return button;
  }

  private upgradeButton() {
    const art = SUNNYSIDE.icons.upgrade_disc;
    // The loader settles on a failed image too.
    const { canUpgrade, isReadOnly } = this.options;
    if (!canUpgrade || isReadOnly || !this.textures.exists(art))
      return undefined;
    const button = this.add
      .image(0, 0, art)
      .setOrigin(0, 0)
      .setInteractive({ cursor: "pointer" });
    button.setScale(UPGRADE.width / button.width);
    this.pressable(button, () => this.options.onUpgrade());
    return button;
  }

  /** The empty cabinet, in art px on cabinet.png. */
  private cabinet() {
    const { capacity } = this.options;
    const image = (art: string, x: number, y: number) =>
      this.add.image(x, y, art).setOrigin(0, 0);
    const lockedArt = grayscaleTexture(this, cabinetArt) ?? cabinetArt;

    return this.add.container(0, 0, [
      image(cabinetArt, 0, 0),
      ...CELLS.slice(capacity).flatMap(({ x, y, width, height }) => [
        // The cabinet again, grey and cut down to this cell.
        image(lockedArt, 0, 0).setCrop(x, y, width, height),
        this.add.rectangle(x, y, width, height, 0x000000, 0.25).setOrigin(0, 0),
      ]),
    ]);
  }

  /** The two halves of the dome of the cabinet, which has its top at `top`. */
  private dome(top: number, cabinetScale: number) {
    const { incubating, incubatorSlots, isReadOnly } = this.options;

    return DOME_PLACES.flatMap(({ slot, ...place }, index): PopupPart[] => {
      const isLocked = index >= incubatorSlots;
      const egg = isLocked ? undefined : incubating[index];
      const x = (slot.x + INCUBATOR_SLOT.width / 2) * cabinetScale;
      const y = top + (slot.y + INCUBATOR_SLOT.height / 2) * cabinetScale;
      const area = {
        x: place.x * cabinetScale,
        y: top + place.y * cabinetScale,
        width: place.width * cabinetScale,
        height: place.height * cabinetScale,
      };

      const slotArt =
        (isLocked && grayscaleTexture(this, incubatorSlotArt)) ||
        incubatorSlotArt;
      const slotSprite = this.add.image(x, y, slotArt).setScale(cabinetScale);
      if (egg) {
        const { image, parts } = this.incubatingEgg(egg, x, y, cabinetScale);
        this.domePlaces.push({ index, area, ...image });
        return [slotSprite, ...parts];
      }

      this.domePlaces.push({
        index,
        area,
        sprite: slotSprite,
        art: slotArt,
        scale: cabinetScale,
      });
      const parts = isLocked
        ? this.lockedDome(slotSprite, place, top, cabinetScale)
        : [slotSprite];
      if (isReadOnly) return parts;

      const zone = this.add
        .zone(area.x, area.y, area.width, area.height)
        .setOrigin(0, 0)
        .setInteractive({ cursor: "pointer" });
      this.pressable(zone, () => {
        if (isLocked) this.say(placeRefusalText("locked", index), "danger");
        else this.options.onIncubate();
      });
      return [...parts, zone];
    });
  }

  /** The half of the dome at `x` greyed out, as a locked cell is [cabinet]. */
  private lockedDome(
    slot: PopupPart,
    { x, width }: Pick<Area, "x" | "width">,
    top: number,
    cabinetScale: number,
  ): PopupPart[] {
    const { y, height } = DOME_FLOOR;
    return [
      this.add
        .image(0, top, grayscaleTexture(this, cabinetArt) ?? cabinetArt)
        .setOrigin(0, 0)
        .setCrop(x, y, width, height)
        .setScale(cabinetScale),
      slot,
      this.add
        .rectangle(
          x * cabinetScale,
          top + y * cabinetScale,
          width * cabinetScale,
          height * cabinetScale,
          0x000000,
          0.25,
        )
        .setOrigin(0, 0),
    ];
  }

  /** An Egg standing at `x`, `y` with its time left under it. */
  private incubatingEgg(
    { eggTier, readyAt }: IncubatingDragonling,
    x: number,
    y: number,
    cabinetScale: number,
  ) {
    const art = EGG_TIER_DETAILS[eggTier].image;
    const native = this.textures.getFrame(art);
    const largest = Math.max(native?.width ?? 1, native?.height ?? 1);
    const scale = Math.min(1, DOME_EGG.size / largest) * cabinetScale;
    const sprite = this.add.image(x, y, art).setOrigin(0.5, 1).setScale(scale);
    const label = this.add.container(x, y + DOME_EGG.labelGap * cabinetScale);
    const [left, right] = DOME_PLACES;
    const maxWidth = (right.slot.x - left.slot.x) * cabinetScale - 1;
    this.timers.push({ readyAt, maxWidth, label, text: undefined });
    return { image: { sprite, art, scale }, parts: [sprite, label] };
  }

  /** Bring the time left on each Egg up to date. */
  private drawTimers() {
    const now = Date.now();
    this.timers.forEach((timer) => {
      const isReady = now >= timer.readyAt;
      const text = isReady
        ? translate("ready")
        : secondsToString(Math.ceil((timer.readyAt - now) / 1000), {
            length: "medium",
            isShortFormat: true,
          });
      if (text === timer.text) return;
      timer.text = text;
      timer.label.removeAll(true);
      const { container, width, height } = new LabelBadge(this, {
        x: 0,
        y: 0,
        text,
        type: isReady ? "success" : "default",
        depth: 0,
      });
      const fit = Math.min(1, timer.maxWidth / width);
      container
        .setScale(fit)
        .setPosition((-width * fit) / 2, (height * (1 - fit)) / 2);
      timer.label.add(container);
    });
  }

  /** What is in the cabinet, which has its top at `top`. */
  private dragonlings(top: number, cabinetScale: number) {
    const { dragonlings, capacity } = this.options;
    return CELLS.slice(0, capacity).flatMap((place, index) => {
      const dragonling = dragonlings[index];
      if (!dragonling) return [];
      const left = place.x + Math.ceil((place.width - DRAGONLING.width) / 2);
      const feet = place.y + place.floor;
      return this.addItem({
        dragged: { type: "dragonling", dragonling },
        area: {
          x: place.x * cabinetScale,
          y: top + place.y * cabinetScale,
          width: place.width * cabinetScale,
          height: place.height * cabinetScale,
        },
        art: getDragonlingArt(dragonling),
        x: (left + DRAGONLING.width / 2) * cabinetScale,
        y: top + (feet - DRAGONLING.height / 2) * cabinetScale,
        scale: cabinetScale,
        onTap: () => {
          this.selected =
            this.selected === dragonling.id ? undefined : dragonling.id;
          this.drawLooks();
        },
      });
    });
  }

  /** The player's Eggs, one slot for each tier. */
  private eggRow(top: number, width: number) {
    const slotWidth = width / EGG_TIERS.length;
    return EGG_TIERS.flatMap((tier, index) => {
      const count = this.options.eggs[tier];
      const centre = slotWidth * (index + 0.5);
      const { size, icon, border, color } = EGG_BOX;
      const box = { x: centre - size / 2, y: top + EGG_COUNT_OVERHANG };

      const back = this.add
        .rectangle(box.x + 1, box.y + 1, size - 2, size - 2, color)
        .setOrigin(0, 0);
      const frame = this.textures.exists(SUNNYSIDE.ui.darkBorder)
        ? [
            addNineSlice(this, SUNNYSIDE.ui.darkBorder, size, size, {
              left: border,
              right: border,
              top: border,
              bottom: border,
            }).setPosition(box.x, box.y),
          ]
        : [];

      const art = EGG_TIER_DETAILS[tier].image;
      const native = this.textures.getFrame(art);
      const largest = Math.max(native?.width ?? 1, native?.height ?? 1);
      const item = this.addItem({
        dragged: { type: "egg", tier },
        area: {
          x: slotWidth * index,
          y: top,
          width: slotWidth,
          height: EGG_ROW_HEIGHT,
        },
        art,
        x: centre,
        y: box.y + size / 2,
        scale: Math.min(1, icon / largest),
        isEmpty: count <= 0,
      });

      const label = pixelText(
        this,
        centre,
        box.y + size + 1,
        translate(EGG_TIER_LABELS[tier]),
        { fontSize: uiFontPx("xxs"), fontFamily: uiFontFamily() },
      ).setOrigin(0.5, 0);
      const fit = Math.min(1, (slotWidth - 1) / label.displayWidth);
      label.setScale(label.scale * fit);

      const badge = new LabelBadge(this, {
        x: 0,
        y: top,
        text: `${count}`,
        depth: 0,
      });
      badge.setPosition(box.x + size + EGG_COUNT_OVERHANG - badge.width, top);

      return [back, ...frame, ...item, label, badge.container];
    });
  }

  /** Something that can be tapped and picked up. Returns its parts. */
  private addItem({
    dragged,
    area,
    art,
    x,
    y,
    scale,
    isEmpty = false,
    onTap = () => undefined,
  }: Omit<Item, "sprite"> & {
    x: number;
    y: number;
    isEmpty?: boolean;
    onTap?: () => void;
  }) {
    const sprite = this.add
      .image(x, y, art)
      .setScale(scale)
      .setAlpha(isEmpty ? DIMMED_ALPHA : 1);
    if (isEmpty) return [sprite];

    const zone = this.add
      .zone(area.x, area.y, area.width, area.height)
      .setOrigin(0, 0)
      .setInteractive({ cursor: "pointer" });
    this.pressable(zone, onTap, this.options.isReadOnly ? undefined : dragged);
    this.items.push({ dragged, area, sprite, art, scale });
    return [sprite, zone];
  }

  /**
   * Run `onTap` when `target` is pressed and let go without moving off, or
   * pick `dragged` up once the press moves.
   */
  private pressable(
    target: Phaser.GameObjects.GameObject,
    onTap: () => void,
    dragged?: Dragged,
  ) {
    target.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.closing || pointer.button !== 0) return;
      // One press at a time: a second finger does nothing.
      const { press } = this;
      if (press && press.pointer !== pointer && press.pointer.isDown) return;
      this.putDown();
      this.press = {
        pointer,
        target,
        x: pointer.x,
        y: pointer.y,
        onTap,
        dragged,
      };
    });
  }

  private onMove(pointer: Phaser.Input.Pointer) {
    const { press } = this;
    if (press?.pointer !== pointer) return;
    // Let go where the page could not hear it.
    if (!pointer.leftButtonDown()) {
      this.cancelPress();
      return;
    }
    if (!this.held) {
      const moved = Math.hypot(pointer.x - press.x, pointer.y - press.y) / DPR;
      const item = press.dragged && this.findItem(press.dragged);
      if (!item || moved <= TAP_SLOP) return;
      const ghost = this.add.image(0, 0, item.art).setDepth(1);
      this.held = { dragged: item.dragged, ghost };
      this.clearMessage();
    }
    this.drag(press);
  }

  private onRelease(
    pointer: Phaser.Input.Pointer,
    over: Phaser.GameObjects.GameObject[],
  ) {
    const { press, held } = this;
    // Another button let go of, with the first still down.
    if (press?.pointer !== pointer || pointer.primaryDown) return;
    if (pointer.wasCanceled) {
      this.cancelPress();
      return;
    }
    if (!held) {
      this.press = undefined;
      if (over.includes(press.target)) press.onTap();
      return;
    }

    this.drag(press);
    const { dragged } = held;
    const target = this.targetUnder(press, dragged);
    const refusal = target && this.refusalText(dragged, target);
    if (!target || refusal) {
      if (refusal) this.say(refusal, "danger");
      this.cancelPress();
      return;
    }
    this.press = undefined;
    this.putDown();
    if (target.type === "dragonling") {
      this.options.onDrop(dragged, target.dragonling);
    } else if (dragged.type === "egg") {
      this.options.onIncubate(dragged.tier);
    }
  }

  /** Forget the press, and send what it was dragging back to its place. */
  private cancelPress() {
    this.press = undefined;
    const { held, popup } = this;
    const item = held && this.findItem(held.dragged);
    if (!item || !popup) {
      this.putDown();
      return;
    }
    this.drawLooks();
    this.tweens.add({
      targets: held.ghost,
      x: popup.x + item.sprite.x * popup.scale,
      y: popup.y + item.sprite.y * popup.scale,
      duration: RETURN_MS,
      onComplete: () => this.putDown(),
    });
  }

  /** Nothing is off its place any more. */
  private putDown() {
    if (this.held) {
      this.tweens.killTweensOf(this.held.ghost);
      this.held.ghost.destroy();
      this.held = undefined;
    }
    this.drawLooks();
  }

  /** Bring what is held to the pointer. */
  private drag({ pointer }: Press) {
    const item = this.held && this.findItem(this.held.dragged);
    if (!this.held || !item || !this.popup) return;
    const { ghost } = this.held;
    ghost.setScale(item.scale * this.popup.scale);
    const lift = pointer.wasTouch ? ghost.displayHeight / 2 + FINGER_GAP : 0;
    ghost.setPosition(pointer.x / DPR, pointer.y / DPR - lift);
    this.drawLooks();
  }

  private findItem(dragged: Dragged) {
    return this.items.find((item) => isSame(item.dragged, dragged));
  }

  /** Where what is held would land. */
  private targetUnder(
    { pointer }: Press,
    dragged: Dragged,
  ): Target | undefined {
    const { popup, held } = this;
    if (!popup || !held) return undefined;
    const contains = ({ area }: { area: Area }, x: number, y: number) =>
      new Phaser.Geom.Rectangle(
        area.x,
        area.y,
        area.width,
        area.height,
      ).contains((x - popup.x) / popup.scale, (y - popup.y) / popup.scale);
    const isUnderHeld = (place: { area: Area }) =>
      contains(place, held.ghost.x, held.ghost.y);

    // Held above a finger, it is over the next place as soon as it is picked
    // up. Until the finger leaves, it is still over its own.
    const own = this.findItem(dragged);
    const isOnOwn = own && contains(own, pointer.x / DPR, pointer.y / DPR);
    const item = isOnOwn ? own : this.items.find(isUnderHeld);
    if (item) {
      return item.dragged.type === "dragonling" ? item.dragged : undefined;
    }
    const place = this.domePlaces.find(isUnderHeld);
    return place && { type: "place", index: place.index };
  }

  /** Why what is dragged can't be dropped there, or undefined if it can. */
  private refusalText(dragged: Dragged, target: Target): string | undefined {
    if (target.type === "dragonling") {
      const receiver = target.dragonling;
      const refusal = getDropRefusal({ dragged, receiver });
      return refusal && dropRefusalText(refusal, dragged, receiver);
    }
    if (dragged.type !== "egg") return translate("terrarium.incubate.onlyEggs");
    const refusal = getPlaceRefusal(target.index, this.room());
    return refusal && placeRefusalText(refusal, target.index);
  }

  private room(): TerrariumRoom {
    const { used, capacity, incubating, incubatorSlots } = this.options;
    return { used, capacity, incubating: incubating.length, incubatorSlots };
  }

  /** Show what is selected or, during a drag, where it can be dropped. */
  private drawLooks() {
    const { press, held } = this;
    const isDragging = press !== undefined && held !== undefined;
    const over = isDragging ? this.targetUnder(press, held.dragged) : undefined;
    let framed: Area | undefined;

    const draw = (
      { sprite, art, scale }: Pick<Item, "sprite" | "art" | "scale">,
      { takesIt, isDimmed }: { takesIt: boolean; isDimmed: boolean },
    ) => {
      const lit = takesIt ? outlinedTexture(this, art, 1) : undefined;
      sprite
        .setTexture(lit?.key ?? art)
        .setScale(scale * (lit?.scale ?? 1))
        .setAlpha(isDimmed ? DIMMED_ALPHA : 1);
    };

    this.items.forEach((item) => {
      const { dragged } = item;
      if (dragged.type === "egg") return;
      const { dragonling } = dragged;
      const takesIt = isDragging && !this.refusalText(held.dragged, dragged);
      const isAway = held !== undefined && isSame(dragged, held.dragged);
      draw(item, { takesIt, isDimmed: isAway || (isDragging && !takesIt) });

      const isFramed = isDragging
        ? takesIt &&
          over?.type === "dragonling" &&
          over.dragonling.id === dragonling.id
        : this.selected === dragonling.id;
      if (isFramed) framed = item.area;
    });

    this.domePlaces.forEach((place) => {
      const { index } = place;
      const takesIt =
        isDragging && !this.refusalText(held.dragged, { type: "place", index });
      draw(place, { takesIt, isDimmed: isDragging && !takesIt });
      if (takesIt && over?.type === "place" && over.index === index) {
        framed = place.area;
      }
    });
    this.drawSelectBox(framed);
  }

  private drawSelectBox(area: Area | undefined) {
    this.selectBox?.removeAll(true);
    if (!area) return;
    SELECT_CORNERS.filter(({ art }) => this.textures.exists(art)).forEach(
      ({ art, x, y }) => {
        const corner = this.add
          .image(area.x + area.width * x, area.y + area.height * y, art)
          .setOrigin(x, y);
        corner.setScale(SELECT_CORNER_SIZE / corner.width);
        this.selectBox?.add(corner);
      },
    );
  }
}

const isSame = (a: Dragged, b: Dragged) =>
  a.type === "egg"
    ? b.type === "egg" && a.tier === b.tier
    : b.type === "dragonling" && a.dragonling.id === b.dragonling.id;

const dropRefusalText = (
  refusal: DropRefusal,
  dragged: Dragged,
  receiver: HatchedDragonling,
) => {
  const { name } = receiver;
  if (refusal === "higherTier" && dragged.type === "dragonling") {
    return translate("terrarium.refused.higherTier", {
      donor: dragged.dragonling.name,
      name,
    });
  }
  return refusal === "self"
    ? translate("terrarium.refused.self")
    : translate("terrarium.refused.full", { name });
};

const placeRefusalText = (refusal: PlaceRefusal, index: number) => {
  if (refusal !== "locked") {
    return translate(`terrarium.incubate.${refusal}`);
  }
  const level = Object.keys(TERRARIUM_LEVELS).find(
    (key) => getTerrariumIncubatorSlots(Number(key)) > index,
  );
  return translate("terrarium.incubate.locked", { level: level ?? "" });
};
