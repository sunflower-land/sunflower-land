import { SUNNYSIDE } from "assets/sunnyside";
import mapJSON from "assets/map/archive_island.json";

import type { SceneId } from "../mmoMachine";
import { Label } from "../containers/Label";
import { BaseScene, type NPCBumpkin } from "./BaseScene";

/** Archie works inside the hut, under its roof. Wade fishes off the dock. */
const BUMPKINS: NPCBumpkin[] = [
  { npc: "archie", x: 328, y: 180 },
  { npc: "wade", x: 88, y: 202, direction: "left" },
];

/** Drawn above the player and the buildings. */
const MARKER_DEPTH = 1000000000;

/** Hidden while the player is in the hut. */
const HUT_FRONT_LAYERS = [
  "Club House Roof",
  "Club House Base",
  "Club House Door",
];

/** Archive Island prototype: a hut, a wharf and a few trees. */
export class ArchiveScene extends BaseScene {
  sceneId: SceneId = "archive_island";

  constructor() {
    super({
      name: "archive_island",
      map: { json: mapJSON },
      audio: { fx: { walk_key: "dirt_footstep" } },
    });
  }

  preload() {
    super.preload();
    this.load.image("archive_rod", SUNNYSIDE.tools.fishing_rod);
  }

  create() {
    this.map = this.make.tilemap({ key: "archive_island" });

    super.create();

    this.initialiseNPCs(BUMPKINS);
    this.addHut();
    this.addWadesRod();
  }

  private addHut() {
    const label = new Label(this, "ARCHIVE", "brown");
    label.setPosition(320, 206);
    label.setDepth(MARKER_DEPTH);
    this.add.existing(label);

    const setInside = (isInside: boolean) => {
      HUT_FRONT_LAYERS.forEach((name) =>
        this.layers[name]?.setVisible(!isInside),
      );
      label.setVisible(!isInside);
      this.npcs.archie?.setVisible(isInside);
    };

    setInside(false);

    this.onCollision["hut_door"] = (player, door) =>
      setInside(
        (player as Phaser.GameObjects.Container).y <=
          (door as Phaser.GameObjects.Rectangle).y,
      );
  }

  /** Bumpkins don't show their tool in the world, so it's drawn in his hand. */
  private addWadesRod() {
    const wade = this.npcs.wade;
    if (!wade) return;

    this.add
      .image(wade.x - 9, wade.y - 1, "archive_rod")
      .setFlipX(true)
      .setDepth(wade.y + 1);
  }
}
