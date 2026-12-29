import Phaser from "phaser";
import { SUNNYSIDE } from "assets/sunnyside";
import cabinetArt from "assets/terrarium/cabinet.png";
import incubatorSlotArt from "assets/terrarium/incubator_slot.png";
import { LabelBadge } from "features/farmEngine/components/LabelBadge";
import { queueImage, runLoader } from "features/farmEngine/core/assets";
import { grayscaleTexture } from "features/farmEngine/core/pixelArt";
import { DPR } from "features/farmEngine/core/rendering";
import { setOverlayTappable } from "features/farmEngine/eventBanners/bannerOverlay";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { translate } from "lib/i18n/translate";
import { MOCK_DRAGONLING_ART, type MockDragonling } from "./lib/mockTerrarium";

export type TerrariumOptions = {
  /** Hatched Dragonlings, in cell order. Any past the open cells are left out. */
  dragonlings: MockDragonling[];
  used: number;
  capacity: number;
  canUpgrade: boolean;
  onUpgrade: () => void;
  onClosing: () => void;
  onClosed: () => void;
};

type Area = { x: number; y: number; width: number; height: number };

/** Everything from here to DRAGONLING is in art px on cabinet.png. */
const CABINET = { width: 61, height: 67 };

const INCUBATOR_SLOTS: Area[] = [
  { x: 13, y: 19, width: 16, height: 2 },
  { x: 32, y: 19, width: 16, height: 2 },
];

/** `floor` is the row a Dragonling's feet stand on, from the cell's top. */
type Cell = Area & { floor: number };

const CELL_ROWS = [
  { y: 32, height: 14, floor: 13 },
  { y: 46, height: 16, floor: 13 },
];

/** Left to right, then top to bottom. */
const CELLS: Cell[] = CELL_ROWS.flatMap((row) =>
  [5, 22, 39].map((x) => ({ x, width: 17, ...row })),
);

const DRAGONLING = { width: 14, height: 11 };

/** Art px, at PIXEL_SCALE CSS px each: the cabinet is twice the usual size. */
const CABINET_SCALE = 2;
const CLOSE_SIZE = 11;
/** upgrade_disc.webp, at the size the other buildings show it. */
const UPGRADE = { width: 18, height: 21 };
const LABEL_GAP = 3;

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
    shade.on("pointerdown", () => shade.once("pointerup", () => this.close()));
    this.tweens.add({
      targets: shade,
      alpha: SHADE_ALPHA,
      duration: POP_IN_MS,
    });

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

  private async begin() {
    LabelBadge.queueAssets(this);
    [
      SUNNYSIDE.icons.close,
      SUNNYSIDE.icons.upgrade_disc,
      cabinetArt,
      incubatorSlotArt,
      ...this.options.dragonlings.map(dragonlingArt),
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
  show(change: Pick<TerrariumOptions, "used" | "capacity" | "canUpgrade">) {
    this.options = { ...this.options, ...change };
    this.redraw();
  }

  private redraw() {
    if (!this.popup || this.closing) return;
    this.tweens.killTweensOf(this.popup);
    this.popup.destroy();
    this.build();
  }

  private build() {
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

    const labels = this.labels(width);
    const top = labels.height + LABEL_GAP;
    const bottom = top + CABINET.height * cabinetScale;

    // In the empty corner beside the cabinet's dome. On a phone that corner is
    // over the HUD's buttons, so there it goes under the cabinet instead.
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

    const parts = [
      ground,
      ...labels.badges,
      this.cabinet().setScale(cabinetScale).setPosition(0, top),
      this.closeButton().setPosition(close.x, close.y),
      ...(upgrade ? [upgrade] : []),
    ];
    parts.forEach((part) => {
      part.x -= width / 2;
      part.y -= height / 2;
    });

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

  /** The space labels, side by side or stacked where they don't fit. */
  private labels(width: number) {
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
    const rows =
      widthOf(badges) <= width ? [badges] : badges.map((badge) => [badge]);

    let y = 0;
    rows.forEach((row) => {
      let x = Math.round((width - widthOf(row)) / 2);
      row.forEach((badge) => {
        badge.setPosition(x, y);
        x += badge.width + LABEL_GAP;
      });
      y += row[0].height + LABEL_GAP;
    });

    return {
      badges: badges.map(({ container }) => container),
      height: y - LABEL_GAP,
    };
  }

  private closeButton() {
    const button = this.add
      .image(0, 0, SUNNYSIDE.icons.close)
      .setOrigin(0, 0)
      .setInteractive({ cursor: "pointer" });
    button.setScale(CLOSE_SIZE / button.width);
    button.on("pointerdown", () =>
      button.once("pointerup", () => this.close()),
    );
    return button;
  }

  private upgradeButton() {
    const art = SUNNYSIDE.icons.upgrade_disc;
    // The loader settles on a failed image too.
    if (!this.options.canUpgrade || !this.textures.exists(art))
      return undefined;
    const button = this.add
      .image(0, 0, art)
      .setOrigin(0, 0)
      .setInteractive({ cursor: "pointer" });
    button.setScale(UPGRADE.width / button.width);
    button.on("pointerdown", () =>
      button.once("pointerup", () => this.options.onUpgrade()),
    );
    return button;
  }

  /** The cabinet and what is in it, in art px on cabinet.png. */
  private cabinet() {
    const { dragonlings, capacity } = this.options;
    const image = (art: string, x: number, y: number) =>
      this.add.image(x, y, art).setOrigin(0, 0);
    const lockedArt = grayscaleTexture(this, cabinetArt) ?? cabinetArt;

    return this.add.container(0, 0, [
      image(cabinetArt, 0, 0),
      ...INCUBATOR_SLOTS.map(({ x, y }) => image(incubatorSlotArt, x, y)),
      ...CELLS.slice(capacity).flatMap(({ x, y, width, height }) => [
        // The cabinet again, grey and cut down to this cell.
        image(lockedArt, 0, 0).setCrop(x, y, width, height),
        this.add.rectangle(x, y, width, height, 0x000000, 0.25).setOrigin(0, 0),
      ]),
      ...CELLS.slice(0, capacity).flatMap(({ x, y, width, floor }, index) => {
        const dragonling = dragonlings[index];
        if (!dragonling) return [];
        return image(
          dragonlingArt(dragonling),
          x + Math.ceil((width - DRAGONLING.width) / 2),
          y + floor - DRAGONLING.height,
        );
      }),
    ]);
  }
}

const dragonlingArt = ({ visual }: MockDragonling) =>
  MOCK_DRAGONLING_ART[visual.sprite][visual.colourway];
