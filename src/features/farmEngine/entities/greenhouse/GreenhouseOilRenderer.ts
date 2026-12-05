import type Phaser from "phaser";
import oilBarrels from "assets/land/oil_barrels.webp";
import oilIcon from "assets/resources/oil.webp";
import { SUNNYSIDE } from "assets/sunnyside";
import type { MachineState } from "features/game/lib/gameMachine";
import { formatNumber } from "lib/utils/formatNumber";
import { translate } from "lib/i18n/translate";
import {
  queueArt,
  resolveArtObject,
  type ArtObject,
} from "../../core/animated";
import { queueImage, runLoader } from "../../core/assets";
import { nativeScale } from "../../core/pixelArt";
import { makeClickable } from "../../core/clickable";
import { DEPTHS } from "../../core/depths";
import { EntityRenderer } from "../EntityRenderer";
import { LabelBadge } from "../../components/LabelBadge";
import { uiLineHeightPx } from "../../core/uiFont";

/**
 * The greenhouse oil machine [greenhouse/GreenhouseOil.tsx]: the barrels at
 * (60.5, 52) inside the 176x192 room, the oil-count label floating above,
 * smoke while anything grows, and a click opening the add-oil modal.
 */

type Slice = {
  oil: number;
  planting: boolean;
};

/** Room-centred world geometry [GreenhouseInside.tsx wrapper at (60.5, 52)]. */
const ROOM = { width: 176, height: 192 };
const BARRELS = {
  x: -ROOM.width / 2 + 60.5,
  y: -ROOM.height / 2 + 52,
  width: 55,
  height: 20,
};

export class GreenhouseOilRenderer extends EntityRenderer<Slice> {
  private barrels?: Phaser.GameObjects.Image;
  private zone?: Phaser.GameObjects.Zone;
  private chip?: LabelBadge;
  private chipKey?: string;
  private smoke?: ArtObject;

  selector(state: MachineState): Slice {
    const greenhouse = state.context.state.greenhouse;
    return {
      oil: greenhouse.oil,
      planting: Object.values(greenhouse.pots).some((pot) => !!pot.plant),
    };
  }

  equals = (a: Slice, b: Slice) => a.oil === b.oil && a.planting === b.planting;

  async sync(slice: Slice) {
    const token = this.beginSync();
    queueImage(this.scene, oilBarrels);
    queueImage(this.scene, oilIcon);
    queueArt(this.scene, SUNNYSIDE.building.smoke);
    LabelBadge.queueAssets(this.scene);
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    const depth = DEPTHS.ENTITY_BASE + BARRELS.y + BARRELS.height;

    if (!this.barrels && this.scene.textures.exists(oilBarrels)) {
      this.barrels = this.scene.add
        .image(BARRELS.x, BARRELS.y, oilBarrels)
        .setOrigin(0, 0)
        .setDepth(depth);
      nativeScale(this.barrels, BARRELS.width);
    }
    // [GreenhouseOil.tsx] the clickable div doesn't wait on the image: the
    // machine opens even if the barrels art failed to load.
    if (!this.zone) {
      this.zone = this.scene.add
        .zone(BARRELS.x, BARRELS.y - 8, BARRELS.width, BARRELS.height + 8)
        .setOrigin(0, 0)
        .setDepth(depth);
      makeClickable(
        this.scene,
        this.zone,
        () => this.bridge.farmModal.open("greenhouseOil"),
        { glow: () => this.barrels },
      );
    }

    // Oil label [GreenhouseOil.tsx]: a real `Label`, its box centred over
    // the barrels (the icon hangs off its left edge) with its top 6px up.
    const text = translate("greenhouse.oilInMachine", {
      oil: formatNumber(slice.oil),
    });
    const chipKey = `${text}#${slice.oil <= 0}`;
    if (chipKey !== this.chipKey) {
      this.chip?.destroy();
      this.chipKey = chipKey;
      this.chip = new LabelBadge(this.scene, {
        x: 0,
        y: BARRELS.y - 6,
        text,
        icon: oilIcon,
        type: slice.oil <= 0 ? "danger" : "default",
        depth: depth + 1,
        lineHeightPx: uiLineHeightPx("xs"),
      });
      this.chip.container.x = BARRELS.x + (BARRELS.width - this.chip.width) / 2;
    }

    // Smoke while any pot grows [GreenhouseOil.tsx left 58, bottom 30].
    if (slice.planting) {
      this.smoke = resolveArtObject(
        this.scene,
        this.smoke,
        SUNNYSIDE.building.smoke,
      );
      if (this.smoke) {
        this.smoke.setOrigin(0, 1);
        const width = 20;
        this.smoke.setScale(width / this.smoke.width);
        this.smoke.setPosition(BARRELS.x + 58, BARRELS.y + BARRELS.height - 30);
        this.smoke.setDepth(depth + 1);
      }
    } else {
      this.smoke?.destroy();
      this.smoke = undefined;
    }
  }

  protected onDestroy() {
    this.barrels?.destroy();
    this.zone?.destroy();
    this.chip?.destroy();
    this.smoke?.destroy();
  }
}
