import { INITIAL_FARM, SQUARE_WIDTH } from "features/game/lib/constants";
import { SpeechBubble } from "./SpeechBubble";
import { buildNPCSheets } from "features/bumpkins/actions/buildNPCSheets";
import { tokenUriBuilder } from "lib/utils/tokenUriBuilder";
import { Label } from "./Label";
import debounce from "lodash.debounce";
import type { Player } from "../types/Room";
import { type NPCName, acknowledgedNPCs } from "lib/npcs";
import type { ReactionName } from "features/pumpkinPlaza/components/Reactions";
import { getAnimationUrl } from "../lib/animations";
import type {
  FactionName,
  GameState,
  InventoryItemName,
  IslandType,
  Order,
} from "features/game/types/game";
import { hasOrderRequirements } from "features/island/delivery/components/Orders";
import { type BumpkinItem, ITEM_IDS } from "features/game/types/bumpkin";
import { CONFIG } from "lib/config";
import { formatNumber } from "lib/utils/formatNumber";
import { KNOWN_IDS } from "features/game/types";
import { getTradeableDisplay } from "features/marketplace/lib/tradeables";

export const NAME_ALIASES: Partial<Record<NPCName, string>> = {
  "pumpkin' pete": "pete",
  "hammerin harry": "auctions",
};
const DELIVERY_ICON_DEPTH = 1000001;
export const NPCS_WITH_ALERTS: Partial<Record<NPCName, boolean>> = {};

export class BumpkinContainer extends Phaser.GameObjects.Container {
  public sprite: Phaser.GameObjects.Sprite | undefined;
  public shadow: Phaser.GameObjects.Sprite | undefined;
  public alert: Phaser.GameObjects.Sprite | undefined;
  public silhouette: Phaser.GameObjects.Sprite | undefined;
  public skull: Phaser.GameObjects.Sprite | undefined;

  public speech: SpeechBubble | undefined;
  public reaction: Phaser.GameObjects.Group;
  public invincible = false;

  public icon: Phaser.GameObjects.Sprite | undefined;
  public fx: Phaser.GameObjects.Sprite | undefined;
  public label: Label | undefined;
  public backfx: Phaser.GameObjects.Sprite | undefined;
  public frontfx: Phaser.GameObjects.Sprite | undefined;
  public backParticles:
    | Phaser.GameObjects.Particles.ParticleEmitter
    | undefined;
  public frontParticles:
    | Phaser.GameObjects.Particles.ParticleEmitter
    | undefined;

  public clothing: Player["clothing"];
  public username: string | undefined;
  public experience: number | undefined;
  public farmId: number | undefined;
  public faction: FactionName | undefined;
  public totalDeliveries: number | undefined;
  public dailyStreak: number | undefined;
  public isVip: boolean | undefined;
  public createdAt: number | undefined;
  public islandType: IslandType | undefined;

  private ready = false;

  // Animation Keys
  private spriteKey: string | undefined;
  private spriteKey2: string | undefined;
  /** Fishing sheet - only loaded once a scene actually asks for a cast. */
  private spriteKey3: string | undefined;
  private spriteKey4: string | undefined;
  private danceAnimationKey: string | undefined;
  private danceSheetRequested = false;
  /** An NPC the player can deliver to right now - it shows the delivery icon */
  public hasDelivery = false;
  private idleAnimationKey: string | undefined;
  private walkingAnimationKey: string | undefined;
  private digAnimationKey: string | undefined;
  private drillAnimationKey: string | undefined;
  private waveAnimationKey: string | undefined;
  private cheerAnimationKey: string | undefined;
  private castingAnimationKey: string | undefined;
  private waitingAnimationKey: string | undefined;
  private reelingAnimationKey: string | undefined;
  /** True from the first cast until the line comes in. */
  private fishing = false;
  /** Whether the fishing sheet has already been asked for this outfit. */
  private fishingSheetRequested = false;
  /** True while a scene is walking this Bumpkin somewhere under its own steam. */
  private scriptedWalk = false;
  private backAuraKey: string | undefined;
  private frontAuraKey: string | undefined;
  private frontAuraAnimationKey: string | undefined;
  private backAuraAnimationKey: string | undefined;
  private direction: "left" | "right" = "right";

  constructor({
    scene,
    x,
    y,
    clothing,
    onClick,
    name,
    direction,
    username,
    experience,
    farmId,
    faction,
    totalDeliveries,
    dailyStreak,
    isVip,
    createdAt,
    islandType,
    showDeliveryIcon,
  }: {
    scene: Phaser.Scene;
    x: number;
    y: number;
    clothing: Player["clothing"];
    onClick?: () => void;
    onCollide?: () => void;
    name?: string;
    direction?: "left" | "right";
    username?: string;
    experience?: number;
    farmId?: number;
    faction?: FactionName;
    totalDeliveries?: number;
    dailyStreak?: number;
    isVip?: boolean;
    createdAt?: number;
    islandType?: IslandType;
    showDeliveryIcon?: boolean;
  }) {
    super(scene, x, y);
    this.scene = scene;
    this.clothing = clothing;
    this.direction = direction ?? "right";
    scene.physics.add.existing(this);

    this.silhouette = scene.add.sprite(0, 0, "silhouette");
    this.add(this.silhouette);
    this.sprite = this.silhouette;

    this.shadow = this.scene.add
      .sprite(0.5, 8, "shadow")
      .setSize(SQUARE_WIDTH, SQUARE_WIDTH);
    this.add(this.shadow).moveTo(this.shadow, 0);

    this.loadSprites(scene);

    this.setSize(SQUARE_WIDTH, SQUARE_WIDTH);

    this.reaction = this.scene.add.group();

    this.username = username;
    this.experience = experience;
    this.farmId = farmId;
    this.faction = faction;
    this.totalDeliveries = totalDeliveries;
    this.dailyStreak = dailyStreak;
    this.isVip = isVip;
    this.createdAt = createdAt;
    this.islandType = islandType;
    this.hasDelivery = !!showDeliveryIcon;

    if (name) {
      const text = NAME_ALIASES[name as NPCName] ?? name;
      const labelType = name === "hammerin harry" ? "gold" : "grey";
      const labelIconKey =
        showDeliveryIcon && this.scene.textures.exists("delivery_icon")
          ? "delivery_icon"
          : undefined;
      const label = new Label(
        this.scene,
        text.toUpperCase(),
        labelType,
        labelIconKey,
        labelIconKey ? DELIVERY_ICON_DEPTH : undefined,
      );
      this.add(label);

      const width = label.width;
      label.setPosition(width / 2, -16);
      if (
        !!NPCS_WITH_ALERTS[name as NPCName] &&
        !acknowledgedNPCs()[name as NPCName] &&
        this.scene.textures.exists("alert")
      ) {
        this.alert = this.scene.add.sprite(1, -23, "alert").setSize(4, 10);
        this.add(this.alert);
      }

      this.label = label;
    }

    // For Debugging Purpose - Check player position
    // Uncomment to see the coordinates
    // const coordinatesText = this.scene.add.text(
    //   x, // X position of the text
    //   y, // Y position of the text (above the NPC and label)
    //   `X: ${x}, Y: ${y}`, // Initial text content
    //   {
    //     fontSize: "4px",
    //     fontFamily: "monospace",
    //     resolution: 4,
    //     color: "#00000",
    //   }, // Style
    // );
    // coordinatesText.setOrigin(0.5);

    // // Update the text whenever the NPC's position changes
    // this.scene.events.on("update", () => {
    //   coordinatesText.setPosition(this.x, this.y + 15); // Adjust to keep it above the NPC
    //   coordinatesText.setText(
    //     `x: ${Math.round(this.x)}, y: ${Math.round(this.y)}`,
    //   ); // Update the coordinates
    // });

    this.scene.add.existing(this);

    if (onClick) {
      this.setInteractive({ cursor: "pointer" }).on(
        "pointerdown",
        (p: Phaser.Input.Pointer) => {
          if (p.downElement.nodeName === "CANVAS") {
            onClick();

            if (name && this.alert?.active) {
              this.alert?.destroy();
            }
          }
        },
      );
    }
    if (clothing.shirt === "Gift Giver") {
      this.showGift();
    }
    if (clothing.hat === "Streamer Hat") {
      this.showCharm();
    }
    this.showAura();
  }

  /** Shows or hides the "!" over a named NPC. */
  public setAlertVisible(visible: boolean) {
    if (!visible) {
      if (this.alert?.active) this.alert.destroy();
      return;
    }

    if (this.alert?.active || !this.label) return;
    if (!this.scene.textures.exists("alert")) return;

    this.alert = this.scene.add.sprite(1, -23, "alert").setSize(4, 10);
    this.add(this.alert);
  }

  public teleport(x: number, y: number) {
    this.setPosition(x, y);
  }

  /**
   * Update delivery icon visibility based on current game state.
   * Call when game state changes (e.g. after completing a delivery) so the icon is removed.
   */
  public updateDeliveryIconVisibility(npcName: NPCName): void {
    const gameState = this.scene.registry.get("gameState") as
      | GameState
      | undefined;
    if (!gameState?.delivery?.orders || !this.label) return;
    const now = Date.now();
    const order = gameState.delivery.orders.find(
      (o: Order) => o.from === npcName && now >= o.readyAt && !o.completedAt,
    );
    const showDeliveryIcon =
      !!order && hasOrderRequirements({ order, state: gameState });
    this.hasDelivery = showDeliveryIcon;
    this.label.setIconVisible(showDeliveryIcon);
  }

  get directionFacing() {
    return this.direction;
  }

  private async loadSprites(scene: Phaser.Scene) {
    this.spriteKey = tokenUriBuilder(this.clothing);
    this.spriteKey2 = `${this.spriteKey}-2`;
    this.idleAnimationKey = `${this.spriteKey}-bumpkin-idle`;
    this.walkingAnimationKey = `${this.spriteKey}-bumpkin-walking`;
    this.digAnimationKey = `${this.spriteKey}-bumpkin-dig`;
    this.drillAnimationKey = `${this.spriteKey}-bumpkin-drilling`;
    this.waveAnimationKey = `${this.spriteKey}-bumpkin-wave`;
    this.cheerAnimationKey = `${this.spriteKey}-bumpkin-cheer`; // Jump animation for now
    this.spriteKey3 = `${this.spriteKey}-3`;
    this.spriteKey4 = `${this.spriteKey}-4`;
    this.danceAnimationKey = `${this.spriteKey}-bumpkin-dance`;
    this.castingAnimationKey = `${this.spriteKey}-bumpkin-casting`;
    this.waitingAnimationKey = `${this.spriteKey}-bumpkin-waiting`;
    this.reelingAnimationKey = `${this.spriteKey}-bumpkin-reeling`;

    await buildNPCSheets({
      parts: this.clothing,
    }); //Removing this causes Aura to not show onload

    if (scene.textures.exists(this.spriteKey)) {
      // If we have idle sheet then we can create the idle animation and set the sprite up straight away
      const idle = scene.add.sprite(0, 2, this.spriteKey).setOrigin(0.5);
      this.add(idle);
      if (this.clothing.aura !== undefined) {
        this.moveTo(idle, 2);
      } else if (this.clothing.aura === undefined && this.shadow?.active) {
        this.moveTo(idle, 1);
      }
      this.sprite = idle;

      if (this.direction === "left") {
        this.faceLeft();
      }

      this.sprite.play(this.idleAnimationKey, true);

      if (this.silhouette?.active) {
        this.silhouette?.destroy();
      }

      this.ready = true;
    } else {
      // Set up base animations
      const url = getAnimationUrl(this.clothing, [
        "idle",
        "walking",
        "dig",
        "drilling",
      ]);
      const idleLoader = scene.load.spritesheet(this.spriteKey, url, {
        frameWidth: 96,
        frameHeight: 64,
      });

      idleLoader.once(`filecomplete-spritesheet-${this.spriteKey}`, () => {
        if (!scene.textures.exists(this.spriteKey as string) || this.ready) {
          return;
        }

        const idle = scene.add
          .sprite(0, 2, this.spriteKey as string)
          .setOrigin(0.5);
        this.add(idle);
        if (this.clothing.aura !== undefined) {
          this.moveTo(idle, 2);
        } else if (this.clothing.aura === undefined && this.shadow?.active) {
          this.moveTo(idle, 1);
        }

        this.sprite = idle;

        if (this.direction === "left") {
          this.faceLeft();
        }

        this.createIdleAnimation(0, 8);
        this.createWalkingAnimation(9, 16);
        this.createDigAnimation(17, 29);
        this.createDrillAnimation(30, 38);
        this.sprite.play(this.idleAnimationKey as string, true);

        this.ready = true;
        if (this.silhouette?.active) {
          this.silhouette?.destroy();
        }
      });

      // Load micro interactions animations
      const url2 = getAnimationUrl(this.clothing, ["wave", "jump"]);
      const secondaryLoader = scene.load.spritesheet(this.spriteKey2, url2, {
        frameWidth: 96,
        frameHeight: 64,
      });

      secondaryLoader.once(
        `filecomplete-spritesheet-${this.spriteKey2}`,
        () => {
          if (!scene.textures.exists(this.spriteKey2 as string)) {
            return;
          }

          // Ensure these animations exist once the secondary sheet is loaded
          if (!this.scene?.anims.exists(this.waveAnimationKey as string)) {
            this.createWaveAnimation(0, 13);
          }

          if (!this.scene?.anims.exists(this.cheerAnimationKey as string)) {
            this.createCheerAnimation(14, 18);
          }
        },
      );
    }

    scene.load.start();
  }

  private createDrillAnimation(start: number, end: number) {
    if (!this.scene || !this.scene.anims) return;

    this.scene.anims.create({
      key: this.drillAnimationKey,
      frames: this.scene.anims.generateFrameNumbers(this.spriteKey as string, {
        start,
        end,
      }),
      frameRate: 10,
      repeat: -1,
    });
  }

  private createDigAnimation(start: number, end: number) {
    if (!this.scene || !this.scene.anims) return;

    this.scene.anims.create({
      key: this.digAnimationKey,
      frames: this.scene.anims.generateFrameNumbers(this.spriteKey as string, {
        start,
        end,
      }),
      frameRate: 10,
      repeat: -1,
    });
  }

  private createIdleAnimation(start: number, end: number) {
    if (!this.scene || !this.scene.anims) return;

    this.scene.anims.create({
      key: this.idleAnimationKey,
      frames: this.scene.anims.generateFrameNumbers(this.spriteKey as string, {
        start,
        end,
      }),
      repeat: -1,
      frameRate: 10,
    });
  }

  private createFrontAuraAnimation() {
    if (!this.scene || !this.scene.anims) return;

    this.scene.anims.create({
      key: this.frontAuraAnimationKey,
      frames: this.scene.anims.generateFrameNumbers(
        this.frontAuraKey as string,
        {
          start: 0,
          end: 7,
        },
      ),
      repeat: -1,
      frameRate: 10,
    });
  }

  private createBackAuraAnimation() {
    if (!this.scene || !this.scene.anims) return;

    this.scene.anims.create({
      key: this.backAuraAnimationKey,
      frames: this.scene.anims.generateFrameNumbers(
        this.backAuraKey as string,
        {
          start: 0,
          end: 7,
        },
      ),
      repeat: -1,
      frameRate: 10,
    });
  }

  private createWalkingAnimation(start: number, end: number) {
    if (!this.scene || !this.scene.anims) return;

    this.scene.anims.create({
      key: this.walkingAnimationKey,
      frames: this.scene.anims.generateFrameNumbers(this.spriteKey as string, {
        start,
        end,
      }),
      repeat: -1,
      frameRate: 10,
    });
  }

  private createWaveAnimation(start: number, end: number) {
    if (!this.scene || !this.scene.anims) return;

    this.scene.anims.create({
      key: this.waveAnimationKey,
      frames: this.scene.anims.generateFrameNumbers(this.spriteKey2 as string, {
        start,
        end, // Only play half of the wave animation
      }),
      repeat: 0,
      frameRate: 10,
    });
  }

  private createCheerAnimation(start: number, end: number) {
    if (!this.scene || !this.scene.anims) return;

    this.scene.anims.create({
      key: this.cheerAnimationKey,
      frames: this.scene.anims.generateFrameNumbers(this.spriteKey2 as string, {
        start,
        end,
      }),
      repeat: 2,
      frameRate: 10,
    });
  }

  public changeClothing(clothing: Player["clothing"]) {
    if (!this.ready) return;
    if (this.clothing.updatedAt === clothing.updatedAt) return;
    this.clothing.updatedAt = clothing.updatedAt;

    if (tokenUriBuilder(clothing) === tokenUriBuilder(this.clothing)) return;
    this.ready = false;
    // The new outfit has its own sheets - the rod goes away with the old one
    this.fishing = false;
    this.fishingSheetRequested = false;
    this.danceSheetRequested = false;
    this.scriptedWalk = false;
    if (this.sprite?.active) {
      this.sprite?.destroy();
    }

    // Putting on Gift Giver
    if (
      this.clothing.shirt !== "Gift Giver" &&
      this.clothing.hat !== "Streamer Hat" && // If wearing streamer hat it won't replace icon with gift giver
      clothing.shirt === "Gift Giver"
    ) {
      this.showGift();
    }

    // Putting on Streamer Hat
    if (
      this.clothing.hat !== "Streamer Hat" &&
      clothing.hat === "Streamer Hat"
    ) {
      this.showCharm();
    }

    // Taking off Gift Giver
    if (
      this.clothing.shirt === "Gift Giver" &&
      this.clothing.hat !== "Streamer Hat" && // If wearing streamer hat it won't remove icon
      clothing.shirt !== "Gift Giver"
    ) {
      this.removeIcon();
    }

    // Taking off Streamer Hat
    if (
      this.clothing.hat === "Streamer Hat" &&
      clothing.hat !== "Streamer Hat"
    ) {
      this.removeIcon();
      if (this.clothing.shirt === "Gift Giver") this.showGift(); // If wearing gift giver it will replace icon with streamer hat
    }

    if (this.clothing.aura === clothing.aura || clothing.aura === undefined) {
      this.removeAura();
    }

    this.clothing = clothing;

    this.loadSprites(this.scene);
    if (clothing.aura !== undefined) {
      this.showAura();
    }

    this.showSmoke();
  }

  public showCharm() {
    if (this.icon) {
      this.removeIcon();
    }

    this.icon = this.scene.add.sprite(0, -14, "charm_icon").setOrigin(0.5);
    this.add(this.icon);

    if (this.scene.textures.exists("sparkle")) {
      this.fx = this.scene.add.sprite(0, -8, "sparkle").setOrigin(0.5).setZ(10);
      this.add(this.fx);

      this.scene.anims.create({
        key: `sparkel_anim`,
        frames: this.scene.anims.generateFrameNumbers("sparkle", {
          start: 0,
          end: 6,
        }),
        repeat: -1,
        frameRate: 10,
      });

      this.fx.play(`sparkel_anim`, true);
    }
  }

  public showGift() {
    if (this.icon) {
      this.removeIcon();
    }

    this.icon = this.scene.add.sprite(0, -12, "gift_icon").setOrigin(0.5);
    this.add(this.icon);

    if (this.scene.textures.exists("sparkle")) {
      this.fx = this.scene.add.sprite(0, -8, "sparkle").setOrigin(0.5).setZ(10);
      this.add(this.fx);

      this.scene.anims.create({
        key: `sparkel_anim`,
        frames: this.scene.anims.generateFrameNumbers("sparkle", {
          start: 0,
          end: 6,
        }),
        repeat: -1,
        frameRate: 10,
      });

      this.fx.play(`sparkel_anim`, true);
    }
  }

  private removeIcon() {
    if (this.icon?.active) {
      this.icon.destroy();
    }

    this.icon = undefined;

    if (this.fx?.active) {
      this.fx.destroy();
    }

    this.fx = undefined;
  }

  public showAura() {
    //If Bumpkin has an Aura equipped
    if (this.frontfx && this.backfx) {
      this.removeAura();
    }

    if (this.clothing?.aura) {
      if (!this.clothing?.aura) return; // Returns when no aura equipped
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      const container = this;
      const auraName = this.clothing.aura;
      const auraID = ITEM_IDS[auraName];

      this.frontAuraKey = `${auraID}-bumpkin-aura-front-sheet`;
      this.frontAuraAnimationKey = `${auraID}-bumpkin-aura-front`;
      this.backAuraKey = `${auraID}-bumpkin-aura-back-sheet`;
      this.backAuraAnimationKey = `${auraID}-bumpkin-aura-back`;

      //Back-Aura
      if (container.scene.textures.exists(this.backAuraKey)) {
        const backaura = container.scene.add
          .sprite(0, -3, this.backAuraKey)
          .setOrigin(0.5);
        this.add(backaura);
        this.moveTo(backaura, 1);
        this.backfx = backaura;

        this.createBackAuraAnimation();
        this.backfx.play(this.backAuraAnimationKey as string, true);

        this.backParticles = container.scene.add.particles(
          0,
          -3.5,
          this.backAuraKey as string,
          {
            lifespan: 1000,
            alpha: { start: 1, end: 0 },
            anim: this.backAuraAnimationKey as string,
            frequency: 500,
            follow: container,
            emitting: false,
          },
        );
      } else {
        const backauraLoader = container.scene.load.spritesheet(
          this.backAuraKey,
          `${CONFIG.PROTECTED_IMAGE_URL}/aura/back/${ITEM_IDS[auraName]}.png`,
          {
            frameWidth: 20,
            frameHeight: 19,
          },
        );

        backauraLoader.once(
          `filecomplete-spritesheet-${this.backAuraKey}`,
          () => {
            if (
              !container.scene.textures.exists(this.backAuraKey as string) ||
              this.ready
            ) {
              return;
            }
            const backaura = container.scene.add
              .sprite(0, -3, this.backAuraKey as string)
              .setOrigin(0.5);
            this.add(backaura);
            this.moveTo(backaura, 1);
            this.backfx = backaura;

            this.createBackAuraAnimation();
            this.backfx.play(this.backAuraAnimationKey as string, true);

            this.backParticles = container.scene.add.particles(
              0,
              -3.5,
              this.backAuraKey as string,
              {
                lifespan: 1000,
                alpha: { start: 1, end: 0 },
                anim: this.backAuraAnimationKey as string,
                frequency: 500,
                follow: container,
                emitting: false,
              },
            );
          },
        );
      }
      //Front-Aura
      if (container.scene.textures.exists(this.frontAuraKey)) {
        const frontaura = container.scene.add
          .sprite(0, 2, this.frontAuraKey)
          .setOrigin(0.5);
        this.add(frontaura);
        this.moveTo(frontaura, 3);
        this.frontfx = frontaura;

        this.createFrontAuraAnimation();
        this.frontfx.play(this.frontAuraAnimationKey as string, true);

        this.frontParticles = container.scene.add.particles(
          0,
          1.5,
          this.frontAuraKey as string,
          {
            lifespan: 1000,
            alpha: { start: 1, end: 0 },
            anim: this.frontAuraAnimationKey as string,
            frequency: 500,
            follow: container,
          },
        );
      } else {
        const frontauraLoader = container.scene.load.spritesheet(
          this.frontAuraKey,
          `${CONFIG.PROTECTED_IMAGE_URL}/aura/front/${ITEM_IDS[auraName]}.png`,
          {
            frameWidth: 20,
            frameHeight: 19,
          },
        );

        frontauraLoader.once(
          `filecomplete-spritesheet-${this.frontAuraKey}`,
          () => {
            if (
              !container.scene.textures.exists(this.frontAuraKey as string) ||
              this.ready
            ) {
              return;
            }
            const frontaura = container.scene.add
              .sprite(0, 2, this.frontAuraKey as string)
              .setOrigin(0.5);
            this.add(frontaura);
            this.moveTo(frontaura, 3);
            this.frontfx = frontaura;

            this.createFrontAuraAnimation();
            this.frontfx.play(this.frontAuraAnimationKey as string, true);

            this.frontParticles = container.scene.add.particles(
              0,
              1.5,
              this.frontAuraKey as string,
              {
                lifespan: 1000,
                alpha: { start: 1, end: 0 },
                anim: this.frontAuraAnimationKey as string,
                frequency: 500,
                follow: container,
              },
            );
          },
        );
      }
    }
  }

  private removeAura() {
    //Removes the Aura before loading sprite
    if (this.frontfx?.active) {
      this.frontfx.destroy();
    }

    this.frontfx = undefined;

    if (this.frontParticles?.active) {
      this.frontParticles.destroy();
    }

    this.frontParticles = undefined;

    if (this.backfx?.active) {
      this.backfx.destroy();
    }

    this.backfx = undefined;

    if (this.backParticles?.active) {
      this.backParticles.destroy();
    }

    this.backParticles = undefined;
  }

  public faceRight() {
    if (this.sprite?.scaleX === 1) return;

    this.direction = "right";
    this.sprite?.setScale(1, 1);

    if (this.speech) {
      this.speech.setScale(1, 1);
      this.speech.changeDirection("right");
    }
  }

  public faceLeft() {
    if (this.sprite?.scaleX === -1) return;

    this.direction = "left";
    this.sprite?.setScale(-1, 1);

    if (this.speech) {
      this.speech.changeDirection("left");
    }
  }

  /**
   * Use a debouncer to allow players new messages not to be destroyed by old timeouts
   */
  destroySpeechBubble = debounce(() => {
    this.stopSpeaking();
  }, 5000);

  /**
   * Use a debouncer to allow players new messages not to be destroyed by old timeouts
   */
  destroyReaction = debounce(() => {
    this.stopReaction();
  }, 5000);

  public stopReaction() {
    this.destroyReaction.cancel();
    // The scene may have shut down before the timeout fired
    if (!this.scene) return;

    this.reaction.clear(true, true);
  }

  public stopSpeaking() {
    if (this.speech?.active) {
      this.speech?.destroy();
    }
    this.speech = undefined;

    this.destroySpeechBubble.cancel();
    this.label?.setVisible(true);
  }

  public speak(text: string) {
    this.stopReaction();
    this.label?.setVisible(false);

    if (this.speech?.active) {
      this.speech.destroy();
    }

    this.speech = new SpeechBubble(
      this.scene,
      text,
      this.sprite?.scaleX === 1 ? "right" : "left",
    );
    this.add(this.speech);

    this.destroySpeechBubble();
  }

  get isSpeaking() {
    return !!this.speech;
  }

  /**
   * Load texture from URL or Data API. Returns immediately if texture already exists.
   * @param key - Texture key
   * @param url - URL or Data API
   * @param onLoad - Callback when texture is loaded. Fired instantly if texture already exists.
   * @returns
   */
  private loadTexture(key: string, url: string, onLoad: () => void) {
    if (this.scene.textures.exists(key)) {
      onLoad();
    } else if (url.startsWith("data:")) {
      this.scene.textures.addBase64(key, url);
      // Wait for this texture only: textures are shared by every scene
      this.scene.textures.once(Phaser.Textures.Events.ADD_KEY + key, () =>
        onLoad(),
      );
    } else {
      this.scene.load.image(key, url);
      this.scene.load.once(`filecomplete-image-${key}`, () => onLoad());
      this.scene.load.start();
    }
  }

  private static REACTION_LABEL_LIFT = 13;

  private _react(
    react: ReactionName | InventoryItemName | "Social Point",
    quantity?: number,
  ) {
    // The texture can finish loading after this Bumpkin has left the scene
    if (!this.scene) return;

    this.stopSpeaking();

    this.reaction.clear(true, true);

    if (!this.scene.textures.exists(react)) {
      return;
    }

    // A named Bumpkin wears a label where the reaction goes - sit above it
    const lift = this.label ? BumpkinContainer.REACTION_LABEL_LIFT : 0;

    let offsetReaction = false;
    if (quantity) {
      const label = this.scene.add.bitmapText(
        0,
        -16 - lift,
        "Teeny Tiny Pixls",
        `+${formatNumber(quantity)}`,
        5,
        1,
      );
      label.setX(-label.width);
      offsetReaction = true;

      this.add(label);
      this.reaction.add(label);
    }

    const reaction = this.scene.add.sprite(0, -14 - lift, react);
    if (reaction.displayWidth > reaction.displayHeight) {
      reaction.displayWidth = 10;
      reaction.scaleY = reaction.scaleX;
    } else {
      reaction.displayHeight = 10;
      reaction.scaleX = reaction.scaleY;
    }

    if (offsetReaction) {
      reaction.setX(reaction.displayWidth / 2);
    }
    this.add(reaction);
    this.reaction.add(reaction);

    this.destroyReaction();
  }

  public react(
    reaction: ReactionName | InventoryItemName | "Social Point",
    quantity?: number,
  ) {
    if (this.scene.textures.exists(reaction)) {
      return this._react(reaction, quantity);
    }

    if (reaction === "Social Point") {
      this.loadTexture(reaction, "world/social_score.webp", () => {
        this._react(reaction, quantity);
      });

      return;
    }

    if (reaction in KNOWN_IDS) {
      const image = getTradeableDisplay({
        id: KNOWN_IDS[reaction as InventoryItemName],
        type: "collectibles",
        state: INITIAL_FARM,
      }).image;

      this.loadTexture(reaction, image, () => {
        this._react(reaction, quantity);
      });
    }

    if (reaction in ITEM_IDS) {
      const image = getTradeableDisplay({
        id: ITEM_IDS[reaction as BumpkinItem],
        type: "wearables",
        state: INITIAL_FARM,
      }).image;

      this.loadTexture(reaction, image, () => {
        this._react(reaction, quantity);
      });
    }
  }

  public dig() {
    if (
      this.sprite?.anims &&
      this.scene?.anims.exists(this.digAnimationKey as string) &&
      this.sprite?.anims.getName() !== this.digAnimationKey
    ) {
      try {
        this.sprite.anims.play(this.digAnimationKey as string, true);
        this.scene.sound.play("dig", { volume: 0.1 });
      } catch (e) {
        // eslint-disable-next-line no-console
        console.log("Bumpkin Container: Error playing dig animation: ", e);
      }
    }
  }

  public drill() {
    if (
      this.sprite?.anims &&
      this.scene?.anims.exists(this.drillAnimationKey as string) &&
      this.sprite?.anims.getName() !== this.drillAnimationKey
    ) {
      try {
        this.sprite.anims.play(this.drillAnimationKey as string, true);
        this.scene.sound.play("drill", { volume: 0.1 });
      } catch (e) {
        // eslint-disable-next-line no-console
        console.log("Bumpkin Container: Error playing drill animation: ", e);
      }
    }
  }

  public walk() {
    // The scene is driving - it started the legs and will stop them
    if (this.scriptedWalk) return;

    // Walking off takes the line out of the water
    if (this.fishing) this.stopFishing();

    if (
      this.sprite?.anims &&
      this.scene?.anims.exists(this.walkingAnimationKey as string) &&
      this.sprite?.anims.getName() !== this.walkingAnimationKey
    ) {
      try {
        this.sprite.anims.play(this.walkingAnimationKey as string, true);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.log("Bumpkin Container: Error playing walk animation: ", e);
      }
    }

    if (this.frontParticles?.active) {
      this.frontParticles.emitting = true;
    }

    if (this.backParticles?.active) {
      this.backParticles.emitting = true;
    }
  }

  public isInteracting() {
    const interactionAnimations = [
      this.waveAnimationKey,
      this.cheerAnimationKey,
      this.danceAnimationKey,
    ];

    return (
      this.sprite?.anims?.isPlaying &&
      interactionAnimations.includes(this.sprite?.anims.getName() as string)
    );
  }

  public idle() {
    // Standing still with the line out is the point - don't drop the rod
    if (this.fishing || this.scriptedWalk) return;

    if (
      this.sprite?.anims &&
      this.scene?.anims.exists(this.idleAnimationKey as string) &&
      this.sprite?.anims.getName() !== this.idleAnimationKey
    ) {
      try {
        this.sprite.anims.play(this.idleAnimationKey as string, true);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.log("Bumpkin Container: Error playing idle animation: ", e);
      }
    }

    if (this.frontParticles?.active) {
      this.frontParticles.emitting = false;
    }

    if (this.backParticles?.active) {
      this.backParticles.emitting = false;
    }
  }

  public wave() {
    if (!this.scene || !this.sprite) return;

    if (
      this.waveAnimationKey &&
      this.scene?.anims.exists(this.waveAnimationKey)
    ) {
      this.sprite.anims.play(this.waveAnimationKey, true);
      return;
    }
  }

  public cheer() {
    if (!this.scene || !this.sprite) return;

    if (
      this.cheerAnimationKey &&
      this.scene?.anims.exists(this.cheerAnimationKey)
    ) {
      this.sprite.anims.play(this.cheerAnimationKey, true);
      return;
    }
  }

  /** Frames on the `dance` sheet, and how many extra times the loop plays. */
  private static DANCE = { start: 0, end: 7, repeat: 2 };

  /**
   * A short celebration, then back to idle. The dance frames live on their
   * own sheet, fetched the first time a Bumpkin is asked to dance. Until the
   * sheet is available the Bumpkin hops on the spot instead. `onDone` runs
   * once they are back in idle.
   */
  public dance(onDone?: () => void) {
    const scene = this.scene;
    const key = this.spriteKey4;
    const animation = this.danceAnimationKey;

    if (!scene || !this.sprite || !key || !animation) return;
    if (this.isInteracting()) return;

    if (scene.anims.exists(animation)) {
      this.playDance(onDone);
      return;
    }

    if (scene.textures.exists(key)) {
      this.createDanceAnimation();
      this.playDance(onDone);
      return;
    }

    // Already on its way - the request that started it will play the dance
    if (this.danceSheetRequested) return;
    this.danceSheetRequested = true;

    const loader = scene.load.spritesheet(
      key,
      getAnimationUrl(this.clothing, ["dance"]),
      { frameWidth: 96, frameHeight: 64 },
    );

    const onError = (file: Phaser.Loader.File) => {
      if (file.key !== key) return;

      stopListening();
      // Let the next dance ask for the sheet again
      this.danceSheetRequested = false;
      if (this.scene && this.sprite?.active) this.hop(onDone);
    };

    const onLoad = () => {
      stopListening();
      if (!this.scene || !this.sprite?.active) return;
      if (!scene.textures.exists(key)) return;

      this.createDanceAnimation();
      this.playDance(onDone);
    };

    const stopListening = () => {
      loader.off(`filecomplete-spritesheet-${key}`, onLoad);
      loader.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
    };

    loader.once(`filecomplete-spritesheet-${key}`, onLoad);
    loader.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);

    scene.load.start();
  }

  private createDanceAnimation() {
    const scene = this.scene;
    const key = this.spriteKey4;
    const animation = this.danceAnimationKey;

    if (!scene?.anims || !key || !animation) return;
    if (scene.anims.exists(animation)) return;

    scene.anims.create({
      key: animation,
      frames: scene.anims.generateFrameNumbers(key, {
        start: BumpkinContainer.DANCE.start,
        end: BumpkinContainer.DANCE.end,
      }),
      repeat: BumpkinContainer.DANCE.repeat,
      frameRate: 10,
    });
  }

  private playDance(onDone?: () => void) {
    this.playThenIdle(this.danceAnimationKey, onDone);
  }

  /**
   * Plays an animation through, then goes back to idle and runs `onFinish`.
   * Returns false when it could not start: the animation is not loaded yet,
   * or the Bumpkin is busy with another one.
   */
  private playThenIdle(animation: string | undefined, onFinish?: () => void) {
    const sprite = this.sprite;

    if (!sprite || !animation || !this.scene?.anims.exists(animation)) {
      return false;
    }
    if (this.isInteracting()) return false;

    const events = Phaser.Animations.Events;
    const finish = () => {
      sprite.off(events.ANIMATION_COMPLETE, finish);
      sprite.off(events.ANIMATION_STOP, stopListening);
      if (!sprite.active) return;
      // Idle first - `onFinish` may start the next animation
      this.idle();
      onFinish?.();
    };
    const stopListening = () => {
      sprite.off(events.ANIMATION_COMPLETE, finish);
    };

    sprite.anims.play(animation, true);

    // Listen only once it is playing - starting it stops the idle animation,
    // which would otherwise end this one straight away.
    sprite.once(events.ANIMATION_COMPLETE, finish);
    sprite.once(events.ANIMATION_STOP, stopListening);

    return true;
  }

  /**
   * Hops on the spot, then idles. As the first hop leaves the ground a heart
   * pops out from behind their name, then drifts up and fades. `onDone` runs
   * once they are back in idle.
   */
  public receive(onDone?: () => void) {
    if (!this.playThenIdle(this.cheerAnimationKey, onDone)) return;

    this.react("heart");

    const [heart] = this.reaction.getChildren() as Phaser.GameObjects.Sprite[];
    if (!heart) return;

    // Where it comes to rest once clear of the name, and where it hides
    const clear = heart.y;
    if (this.label) {
      heart.setY(this.label.y);
      this.moveBelow<Phaser.GameObjects.GameObject>(heart, this.label);
    }

    this.scene.tweens.chain({
      targets: heart,
      tweens: [
        // One hop is half a second - be out by the top of the first
        { y: clear, duration: 250, ease: "Back.easeOut" },
        { y: clear - 8, alpha: 0, duration: 1000, ease: "Sine.easeIn" },
      ],
      onComplete: () => {
        // Something else may have replaced the heart in the meantime
        if (heart.active) this.stopReaction();
      },
    });
  }

  /**
   * Turns to whoever is at `target`, waves once, then turns back and idles.
   * Returns false when the wave could not start.
   */
  public greet(target: { x: number }) {
    const facing = this.direction;

    const started = this.playThenIdle(this.waveAnimationKey, () => {
      if (facing === "left") this.faceLeft();
      else this.faceRight();
    });
    if (!started) return false;

    if (target.x < this.x) this.faceLeft();
    else if (target.x > this.x) this.faceRight();

    return true;
  }

  /**
   * Stand-in for the dance when its sheet cannot be fetched: hop on the spot,
   * turning on every hop, then settle back into idle facing the original way.
   */
  private hop(onDone?: () => void) {
    const key = this.cheerAnimationKey;
    const sprite = this.sprite;

    if (!this.scene || !sprite || !key || !this.scene.anims.exists(key)) return;
    if (this.isInteracting()) return;

    const facing = this.direction;
    const events = Phaser.Animations.Events;

    const turn = () => {
      if (this.direction === "left") {
        this.faceRight();
      } else {
        this.faceLeft();
      }
    };

    const cleanUp = () => {
      sprite.off(events.ANIMATION_REPEAT, turn);
      sprite.off(events.ANIMATION_COMPLETE, finish);
      sprite.off(events.ANIMATION_STOP, cleanUp);

      if (!sprite.active) return;

      if (facing === "left") {
        this.faceLeft();
      } else {
        this.faceRight();
      }
    };

    const finish = () => {
      cleanUp();
      if (!sprite.active) return;
      this.idle();
      onDone?.();
    };

    sprite.anims.play(key, true);

    // Listen only once the hop is playing - starting it stops the idle
    // animation, which would otherwise end the hop straight away.
    sprite.on(events.ANIMATION_REPEAT, turn);
    sprite.once(events.ANIMATION_COMPLETE, finish);
    sprite.once(events.ANIMATION_STOP, cleanUp);
  }

  // -------------------------------------------------------------------
  // Fishing
  //
  // The casting, waiting and reeling frames live on a third sheet, only
  // fetched the first time a scene asks a Bumpkin to cast - most scenes
  // never fish, and every player in the room would otherwise pull it.
  // The line stays in the water between reels: `castRod` runs the cast and
  // settles into the waiting loop, `reelRod` plays one pull and drops back
  // into it, and walking anywhere takes the line out again.
  // -------------------------------------------------------------------

  /** Frame ranges on `casting_waiting_reeling`, in that order. */
  private static FISHING_FRAMES = {
    casting: { start: 0, end: 14 },
    waiting: { start: 15, end: 23 },
    reeling: { start: 24, end: 36 },
  };

  public get isFishing() {
    return this.fishing;
  }

  /** Cast the line out and hold it there. Safe to call while already fishing. */
  public castRod() {
    if (!this.scene || !this.sprite) return;
    this.fishing = true;

    this.withFishingSheet(() => {
      if (!this.fishing || !this.sprite?.anims) return;

      // The line is already out - don't re-cast over a reel in progress
      const playing = this.sprite.anims.getName();
      if (
        playing === this.castingAnimationKey ||
        playing === this.waitingAnimationKey ||
        playing === this.reelingAnimationKey
      ) {
        return;
      }

      this.playFishing(this.castingAnimationKey);
    });
  }

  /** One pull on the rod, then back to holding the line out. */
  public reelRod() {
    if (!this.scene || !this.sprite) return;
    this.fishing = true;

    this.withFishingSheet(() => {
      if (!this.fishing) return;
      this.playFishing(this.reelingAnimationKey);
    });
  }

  /** Line comes in - back to standing about. */
  public stopFishing() {
    if (!this.fishing) return;
    this.fishing = false;

    if (this.sprite?.anims && this.idleAnimationKey) {
      this.sprite.anims.stop();
      this.idle();
    }
  }

  /**
   * Play a one-shot fishing animation and settle into the waiting loop.
   *
   * A pull already under way is left alone: mashing the button through one
   * reel would otherwise queue up a `waiting` chain per click, and since
   * `waiting` loops forever none of them would ever be reached.
   */
  private playFishing(key: string | undefined) {
    if (!key || !this.sprite?.anims || !this.scene?.anims.exists(key)) return;
    if (this.sprite.anims.getName() === key && this.sprite.anims.isPlaying) {
      return;
    }

    try {
      this.sprite.anims.play(key);

      if (
        this.waitingAnimationKey &&
        this.scene.anims.exists(this.waitingAnimationKey)
      ) {
        this.sprite.anims.chain(this.waitingAnimationKey);
      }
    } catch (e) {
      // eslint-disable-next-line no-console
      console.log("Bumpkin Container: Error playing fishing animation: ", e);
    }
  }

  /**
   * Run `onReady` once the fishing sheet and its animations exist. The sheet
   * is fetched at most once per outfit; a failed fetch just leaves the
   * Bumpkin standing there rather than breaking the cast.
   */
  private withFishingSheet(onReady: () => void) {
    const scene = this.scene;
    const key = this.spriteKey3;
    if (!scene || !key) return;

    if (
      this.castingAnimationKey &&
      scene.anims.exists(this.castingAnimationKey)
    ) {
      onReady();
      return;
    }

    if (scene.textures.exists(key)) {
      this.createFishingAnimations();
      onReady();
      return;
    }

    // Already on its way - the click that started it will run `onReady`
    if (this.fishingSheetRequested) return;
    this.fishingSheetRequested = true;

    const url = getAnimationUrl(this.clothing, [
      "casting",
      "waiting",
      "reeling",
    ]);
    const loader = scene.load.spritesheet(key, url, {
      frameWidth: 96,
      frameHeight: 64,
    });

    loader.once(`filecomplete-spritesheet-${key}`, () => {
      if (!scene.textures.exists(key)) return;

      this.createFishingAnimations();
      onReady();
    });

    scene.load.start();
  }

  private createFishingAnimations() {
    const scene = this.scene;
    const sheet = this.spriteKey3;
    if (!scene?.anims || !sheet) return;

    const { casting, waiting, reeling } = BumpkinContainer.FISHING_FRAMES;

    if (
      this.castingAnimationKey &&
      !scene.anims.exists(this.castingAnimationKey)
    ) {
      scene.anims.create({
        key: this.castingAnimationKey,
        frames: scene.anims.generateFrameNumbers(sheet, casting),
        frameRate: 14,
        repeat: 0,
      });
    }

    if (
      this.waitingAnimationKey &&
      !scene.anims.exists(this.waitingAnimationKey)
    ) {
      scene.anims.create({
        key: this.waitingAnimationKey,
        frames: scene.anims.generateFrameNumbers(sheet, waiting),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (
      this.reelingAnimationKey &&
      !scene.anims.exists(this.reelingAnimationKey)
    ) {
      scene.anims.create({
        key: this.reelingAnimationKey,
        frames: scene.anims.generateFrameNumbers(sheet, reeling),
        frameRate: 16,
        repeat: 0,
      });
    }
  }

  // -------------------------------------------------------------------
  // Scripted walking
  //
  // A scene sometimes needs to walk a Bumpkin somewhere itself - onto a
  // fishing spot, say. While it does, `BaseScene.update` must not put the
  // legs back to idle every frame, so `walk` and `idle` stand down and the
  // scene owns the animation until it hands back.
  // -------------------------------------------------------------------

  public get isWalkingScripted() {
    return this.scriptedWalk;
  }

  /** Start the legs and hold them going until `endScriptedWalk`. */
  public startScriptedWalk() {
    if (this.scriptedWalk) return;

    // The rod comes out of the water first, and `walk` has to run before the
    // flag is set or it would stand itself down
    this.stopFishing();
    this.walk();
    this.scriptedWalk = true;
  }

  /** Hand the Bumpkin back - it stands where the scene left it. */
  public endScriptedWalk() {
    if (!this.scriptedWalk) return;

    this.scriptedWalk = false;
    this.idle();
  }

  public hitPlayer() {
    this.invincible = true;

    // make sprite flash opacity
    const tween = this.scene.tweens.add({
      targets: this.sprite,
      alpha: 0.5,
      duration: 100,
      ease: "Linear",
      repeat: -1,
      yoyo: true,
    });

    setTimeout(() => {
      this.invincible = false;

      if (tween && tween.isPlaying()) {
        tween.remove();
      }
    }, 2000);
  }

  private destroyed = false;
  public disappear() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const container = this;

    if (container.destroyed || !container.scene || !container.active) {
      return;
    }

    this.destroyed = true;

    if (this.sprite?.active) {
      this.sprite?.destroy();
    }
    if (this.shadow?.active) {
      this.shadow?.destroy();
    }
    this.removeAura();
    if (this.icon?.active) {
      this.icon?.destroy();
    }
    if (this.fx?.active) {
      this.fx?.destroy();
    }

    const poof = this.scene.add.sprite(0, 4, "poof").setOrigin(0.5);
    this.add(poof);

    this.scene.anims.create({
      key: `poof_anim`,
      frames: this.scene.anims.generateFrameNumbers("poof", {
        start: 0,
        end: 8,
      }),
      repeat: 0,
      frameRate: 10,
    });

    poof.play(`poof_anim`, true);

    // Listen for the animation complete event
    poof.on("animationcomplete", function (animation: { key: string }) {
      if (animation.key === "poof_anim" && container.active) {
        container.destroy();
      }
    });
  }

  public showSmoke() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const container = this;

    if (container.destroyed || !container.scene) {
      return;
    }

    if (container.scene.textures.exists("smoke")) {
      const poof = this.scene.add.sprite(0, 4, "smoke").setOrigin(0.5);
      this.add(poof);
      this.bringToTop(poof);

      this.scene.anims.create({
        key: `smoke_anim`,
        frames: this.scene.anims.generateFrameNumbers("smoke", {
          start: 0,
          end: 20,
        }),
        repeat: -1,
        frameRate: 10,
      });

      poof.play(`smoke_anim`, true);

      // Listen for the animation complete loop event
      poof.on("animationrepeat", function (animation: { key: string }) {
        if (animation.key === "smoke_anim" && container.ready && poof.active) {
          // This block will execute every time the animation loop completes
          poof.destroy();
        }
      });
    }
  }

  public addOnClick(onClick: () => void) {
    this.setInteractive({ cursor: "pointer" }).on(
      "pointerdown",
      (p: Phaser.Input.Pointer) => {
        if (p.downElement.nodeName === "CANVAS") {
          onClick();
        }
      },
    );
  }
}
