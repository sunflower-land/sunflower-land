import { getWearableArtId } from "features/game/types/wearableReplicas";
import type { NPCArt } from "lib/npcArt";
import { INITIAL_FARM, SQUARE_WIDTH } from "features/game/lib/constants";
import { SpeechBubble } from "./SpeechBubble";
import { type BumpkinParts, tokenUriBuilder } from "lib/utils/tokenUriBuilder";
import { Label } from "./Label";
import debounce from "lodash.debounce";
import type { Player } from "../types/Room";
import { type NPCName, acknowledgedNPCs } from "lib/npcs";
import type { ReactionName } from "features/pumpkinPlaza/components/Reactions";
import { getAnimationUrl } from "../lib/animations";
import { type OutfitSheets, outfitSheets } from "../lib/outfitSheets";
import { genericOutfitFor } from "../lib/genericOutfits";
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

/**
 * Frame ranges per sheet. Each sheet is one row of 96 x 64 frames, the
 * named animations back to back in the order they were asked for.
 *   base  ("")   idle, walking           - loaded up front
 *   "-2"         wave, jump              - on first wave or cheer
 *   "-3"         casting, waiting, reeling [FISHING_FRAMES]
 *   "-4"         dance                     [DANCE]
 *   "-5"         dig, drilling           - on first dig or drill
 * Bumpkins that aren't other players in a crowd (the local player, NPCs,
 * minigame Bumpkins) load "-2" straight after the base sheet, and all but
 * NPCs "-5" too. The rest fetch them on first use [withExtraSheet].
 */

/**
 * An extra sheet that landed after its outfit was freed [outfitSheets.ts]
 * has nothing left to free it: remove it. Kept when the outfit is loaded
 * again (someone else wears it), to be freed with it.
 */
function dropOrphanedSheet(scene: Phaser.Scene, base: string, key: string) {
  if (scene.textures.exists(base)) return false;
  if (scene.textures.exists(key)) scene.textures.remove(key);
  return true;
}

const BASE_FRAMES = {
  idle: { start: 0, end: 8 },
  walking: { start: 9, end: 16 },
};
const WAVE_FRAMES = {
  wave: { start: 0, end: 13 },
  cheer: { start: 14, end: 18 },
};
const DIG_FRAMES = {
  dig: { start: 0, end: 12 },
  drilling: { start: 13, end: 21 },
};
type ExtraSheet = "wave" | "dig";

/**
 * Create an animation unless one with its key exists. Outfits, auras and
 * effects are shared by many Bumpkins, and Phaser warns on (and ignores)
 * every duplicate `create`.
 */
function createAnimOnce(
  anims: Phaser.Animations.AnimationManager,
  config: Phaser.Types.Animations.Animation,
) {
  if (config.key && anims.exists(config.key)) return;
  anims.create(config);
}

export class BumpkinContainer extends Phaser.GameObjects.Container {
  public sprite: Phaser.GameObjects.Sprite | undefined;
  public shadow: Phaser.GameObjects.Sprite | undefined;
  public alert: Phaser.GameObjects.Sprite | undefined;
  public silhouette: Phaser.GameObjects.Sprite | undefined;
  public skull: Phaser.GameObjects.Sprite | undefined;

  public speech: SpeechBubble | undefined;
  /** What the current reaction drew (icon, "+N"); cleared with it. */
  private reactionParts: Phaser.GameObjects.GameObject[] = [];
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
  /** The badge beside the name [getPlayerBadgeKey]; set by the scene. */
  public badge: string | undefined;
  public totalDeliveries: number | undefined;
  public dailyStreak: number | undefined;
  public isVip: boolean | undefined;
  public createdAt: number | undefined;
  public islandType: IslandType | undefined;

  private ready = false;

  /**
   * Another player in a crowd: their outfit loads through the shared queue
   * (nearest first), their extra sheets only when needed, and past the
   * outfit cap they wear a generic look [setOutfitAllowed].
   */
  private managed: boolean;
  /** Hand-drawn sheets, for an NPC that isn't made of wearables. */
  private art: NPCArt | undefined;
  /** Load the wave sheet straight after the base sheet. */
  private eagerWaveSheet: boolean;
  /** Load the dig sheet straight after the base sheet. */
  private eagerDigSheet: boolean;
  private outfitAllowed = true;
  private sheets: OutfitSheets;
  /** The outfit sheet drawn now, and the one being loaded; both held. */
  private drawnKey: string | undefined;
  private drawnParts: BumpkinParts | undefined;
  private pendingKey: string | undefined;
  private cancelPending?: () => void;
  /** Extra sheets on their way, with what to do once they arrive. */
  private extraSheetRequests = new Map<string, (() => void) | undefined>();
  /** Name, aura and pet are drawn [BaseScene crowd detail]. */
  private fullDetail = true;

  // Animation Keys
  private spriteKey: string | undefined;
  private spriteKey2: string | undefined;
  /** Fishing sheet - only loaded once a scene actually asks for a cast. */
  private spriteKey3: string | undefined;
  private spriteKey4: string | undefined;
  private spriteKey5: string | undefined;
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
    physics = true,
    managed = false,
    npc = false,
    art,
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
    /**
     * Give the Bumpkin an Arcade body (default). Other players' Bumpkins
     * don't need one: nothing collides with them [BaseScene.createPlayer].
     */
    physics?: boolean;
    /** Another player in a crowd [managed field]. */
    managed?: boolean;
    /** An NPC: its dig sheet loads only if it plays it. */
    npc?: boolean;
    /** Hand-drawn sheets to use in place of the clothing [npcArt.ts]. */
    art?: NPCArt;
  }) {
    super(scene, x, y);
    this.scene = scene;
    this.clothing = clothing;
    this.managed = managed;
    this.art = art;
    // NPCs greet and celebrate from the wave sheet [greet, receive]
    this.eagerWaveSheet = !managed;
    this.eagerDigSheet = !managed && !npc;
    this.farmId = farmId;
    this.sheets = outfitSheets(scene.game);
    this.direction = direction ?? "right";
    if (physics) scene.physics.add.existing(this);

    this.silhouette = scene.add.sprite(0, 0, "silhouette");
    this.add(this.silhouette);
    this.sprite = this.silhouette;

    this.shadow = this.scene.add
      .sprite(0.5, 8, "shadow")
      .setSize(SQUARE_WIDTH, SQUARE_WIDTH);
    this.add(this.shadow).moveTo(this.shadow, 0);

    this.loadSprites(scene);

    this.setSize(SQUARE_WIDTH, SQUARE_WIDTH);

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

  /** The outfit's sheets are loaded and it is drawn in them. */
  get isReady() {
    return this.ready;
  }

  get directionFacing() {
    return this.direction;
  }

  /** The outfit drawn for this Bumpkin: theirs, or generic past the cap. */
  private get lookParts(): BumpkinParts {
    return this.managed && !this.outfitAllowed
      ? genericOutfitFor(this.farmId)
      : this.clothing;
  }

  /** The key of the outfit this Bumpkin wears [outfitSheets.ts]. */
  get outfitKey() {
    if (this.outfitKeyFor !== this.clothing) {
      this.outfitKeyFor = this.clothing;
      this.cachedOutfitKey = tokenUriBuilder(this.clothing);
    }
    return this.cachedOutfitKey as string;
  }
  private outfitKeyFor: unknown;
  private cachedOutfitKey: string | undefined;

  /**
   * Ask for the look's base sheet. Whatever is drawn now stays until it
   * arrives [drawLook].
   */
  private loadSprites(scene: Phaser.Scene) {
    const parts = this.lookParts;
    const key = this.art?.key ?? tokenUriBuilder(parts);
    if (key === this.pendingKey) return;

    // Hold the new look before letting go of a pending one, so a sheet
    // they share isn't freed in between.
    this.sheets.acquire(key);
    this.dropPending();
    if (key === this.drawnKey) {
      // Back to what is drawn: nothing to load.
      this.sheets.release(key);
      return;
    }

    this.pendingKey = key;
    this.cancelPending = this.sheets.load(
      key,
      this.art?.idleWalking ?? getAnimationUrl(parts, ["idle", "walking"]),
      {
        scene,
        // The generic look is shared by everyone past the cap: never wait.
        force: !this.managed || !this.outfitAllowed,
        priority: () => this.outfitPriority(),
        onReady: () => this.drawLook(key, parts),
      },
    );
  }

  /** Nearer the camera (which follows the local player) loads sooner. */
  private outfitPriority() {
    const camera = this.scene?.cameras?.main;
    if (!camera) return Number.MAX_SAFE_INTEGER;
    return Phaser.Math.Distance.Between(
      this.x,
      this.y,
      camera.midPoint.x,
      camera.midPoint.y,
    );
  }

  private dropPending() {
    this.cancelPending?.();
    this.cancelPending = undefined;
    if (this.pendingKey) this.sheets.release(this.pendingKey);
    this.pendingKey = undefined;
  }

  private setSheetKeys(key: string) {
    this.spriteKey = key;
    this.spriteKey2 = `${key}-2`;
    this.spriteKey3 = `${key}-3`;
    this.spriteKey4 = `${key}-4`;
    this.spriteKey5 = `${key}-5`;
    this.idleAnimationKey = `${key}-bumpkin-idle`;
    this.walkingAnimationKey = `${key}-bumpkin-walking`;
    this.digAnimationKey = `${key}-bumpkin-dig`;
    this.drillAnimationKey = `${key}-bumpkin-drilling`;
    this.waveAnimationKey = `${key}-bumpkin-wave`;
    this.cheerAnimationKey = `${key}-bumpkin-cheer`; // Jump animation for now
    this.danceAnimationKey = `${key}-bumpkin-dance`;
    this.castingAnimationKey = `${key}-bumpkin-casting`;
    this.waitingAnimationKey = `${key}-bumpkin-waiting`;
    this.reelingAnimationKey = `${key}-bumpkin-reeling`;
  }

  /** Swap in a look whose base sheet has arrived. */
  private drawLook(key: string, parts: BumpkinParts) {
    const scene = this.scene;
    if (!scene || this.pendingKey !== key) return;
    if (!scene.textures.exists(key)) return;

    this.cancelPending = undefined;
    this.pendingKey = undefined;
    if (this.drawnKey && this.drawnKey !== key) {
      this.sheets.release(this.drawnKey);
    }
    this.drawnKey = key;
    this.drawnParts = parts;
    this.extraSheetRequests.clear();
    this.setSheetKeys(key);

    const previous = this.sprite;
    const wasWalking =
      !!previous?.anims?.isPlaying &&
      previous.anims.getName() === this.walkingAnimationKey;

    const sprite = scene.add.sprite(0, 2, key).setOrigin(0.5);
    this.add(sprite);
    if (this.clothing.aura !== undefined) {
      this.placeAt(sprite, 2);
    } else if (this.shadow?.active) {
      this.placeAt(sprite, 1);
    }
    this.sprite = sprite;

    if (this.direction === "left") {
      this.faceLeft();
    }

    this.createIdleAnimation(BASE_FRAMES.idle.start, BASE_FRAMES.idle.end);
    this.createWalkingAnimation(
      BASE_FRAMES.walking.start,
      BASE_FRAMES.walking.end,
    );
    sprite.play(
      (wasWalking ? this.walkingAnimationKey : this.idleAnimationKey) as string,
      true,
    );
    if (this.culled) sprite.anims.pause();

    if (previous && previous !== sprite && previous.active) {
      previous.destroy();
    }
    if (this.silhouette?.active) {
      this.silhouette.destroy();
    }

    this.ready = true;

    if (this.eagerWaveSheet) this.withExtraSheet("wave");
    if (this.eagerDigSheet) this.withExtraSheet("dig");
  }

  /**
   * Run `onReady` once an extra sheet and its animations exist. Fetched at
   * most once per look; a failed fetch leaves the Bumpkin as it is.
   */
  private withExtraSheet(sheet: ExtraSheet, onReady?: () => void) {
    const scene = this.scene;
    const base = this.drawnKey;
    const parts = this.drawnParts;
    if (!scene || !base || !parts) return;

    const key = sheet === "wave" ? `${base}-2` : `${base}-5`;
    const createAnimations = () => {
      if (sheet === "wave") {
        this.createWaveAnimation(WAVE_FRAMES.wave.start, WAVE_FRAMES.wave.end);
        this.createCheerAnimation(
          WAVE_FRAMES.cheer.start,
          WAVE_FRAMES.cheer.end,
        );
      } else {
        this.createDigAnimation(DIG_FRAMES.dig.start, DIG_FRAMES.dig.end);
        this.createDrillAnimation(
          DIG_FRAMES.drilling.start,
          DIG_FRAMES.drilling.end,
        );
      }
    };

    if (scene.textures.exists(key)) {
      createAnimations();
      onReady?.();
      return;
    }

    // Already on its way: the latest ask runs when it lands.
    if (this.extraSheetRequests.has(key)) {
      if (onReady) this.extraSheetRequests.set(key, onReady);
      return;
    }
    this.extraSheetRequests.set(key, onReady);

    const loader = scene.load.spritesheet(
      key,
      sheet === "wave" && this.art
        ? this.art.waveJump
        : getAnimationUrl(
            parts,
            sheet === "wave" ? ["wave", "jump"] : ["dig", "drilling"],
          ),
      { frameWidth: 96, frameHeight: 64 },
    );

    const onLoad = () => {
      stopListening();
      const run = this.extraSheetRequests.get(key);
      this.extraSheetRequests.delete(key);
      if (dropOrphanedSheet(scene, base, key)) return;
      // Gone, or wearing another look by now
      if (!this.scene || this.drawnKey !== base) return;
      if (!scene.textures.exists(key)) return;

      createAnimations();
      run?.();
    };
    const onError = (file: Phaser.Loader.File) => {
      if (file.key !== key) return;
      stopListening();
      this.extraSheetRequests.delete(key);
    };
    const stopListening = () => {
      loader.off(`filecomplete-spritesheet-${key}`, onLoad);
      loader.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
    };

    loader.once(`filecomplete-spritesheet-${key}`, onLoad);
    loader.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
    scene.load.start();
  }

  /**
   * Past the outfit cap, another player wears a generic look until they
   * are among the nearest again. What is drawn stays until the new look's
   * sheet arrives.
   */
  public setOutfitAllowed(allowed: boolean) {
    if (!this.managed || this.outfitAllowed === allowed) return;
    this.outfitAllowed = allowed;
    if (this.scene) this.loadSprites(this.scene);
  }

  /**
   * Full detail (name, aura, pet, reactions) or the Bumpkin alone. The
   * name is the scene's to show [BaseScene crowd detail].
   */
  public setDetail(full: boolean) {
    if (this.fullDetail === full) return;
    this.fullDetail = full;
    this.updateEffects();
  }

  get hasFullDetail() {
    return this.fullDetail;
  }

  /** Aura sprites and particles follow the detail level and culling. */
  private updateEffects() {
    const shown = this.fullDetail;
    [this.frontfx, this.backfx].forEach((fx) => {
      if (!fx?.active) return;
      if (fx.visible !== shown) fx.setVisible(shown);
      if (!shown || this.culled) fx.anims.pause();
      else fx.anims.resume();
    });

    // Aura particles live outside the container (they follow it).
    // A paused emitter is inactive [ParticleEmitter.pause]: only a destroyed
    // one has no scene.
    [this.frontParticles, this.backParticles].forEach((particles) => {
      if (!particles?.scene) return;
      const visible = shown && !this.culled;
      particles.setVisible(visible);
      if (visible) particles.resume();
      else particles.pause();
    });
  }

  /** Let go of the outfit sheets this Bumpkin holds. */
  private releaseLooks() {
    this.dropPending();
    if (this.drawnKey) this.sheets.release(this.drawnKey);
    this.drawnKey = undefined;
  }

  public destroy(fromScene?: boolean) {
    this.releaseLooks();
    super.destroy(fromScene);
  }

  private createDrillAnimation(start: number, end: number) {
    if (!this.scene || !this.scene.anims) return;

    createAnimOnce(this.scene.anims, {
      key: this.drillAnimationKey,
      frames: this.scene.anims.generateFrameNumbers(this.spriteKey5 as string, {
        start,
        end,
      }),
      frameRate: 10,
      repeat: -1,
    });
  }

  private createDigAnimation(start: number, end: number) {
    if (!this.scene || !this.scene.anims) return;

    createAnimOnce(this.scene.anims, {
      key: this.digAnimationKey,
      frames: this.scene.anims.generateFrameNumbers(this.spriteKey5 as string, {
        start,
        end,
      }),
      frameRate: 10,
      repeat: -1,
    });
  }

  private createIdleAnimation(start: number, end: number) {
    if (!this.scene || !this.scene.anims) return;

    createAnimOnce(this.scene.anims, {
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

    createAnimOnce(this.scene.anims, {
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

    createAnimOnce(this.scene.anims, {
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

    createAnimOnce(this.scene.anims, {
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

    createAnimOnce(this.scene.anims, {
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

    createAnimOnce(this.scene.anims, {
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
    // The old outfit's sheets go with its sprite
    this.releaseLooks();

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

      createAnimOnce(this.scene.anims, {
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

      createAnimOnce(this.scene.anims, {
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
    // Either half may be up while the other is still loading
    if (this.frontfx || this.backfx) {
      this.removeAura();
    }

    if (this.clothing?.aura) {
      if (!this.clothing?.aura) return; // Returns when no aura equipped
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      const container = this;
      const auraName = this.clothing.aura;
      const auraID = getWearableArtId(ITEM_IDS[auraName]);

      this.frontAuraKey = `${auraID}-bumpkin-aura-front-sheet`;
      this.frontAuraAnimationKey = `${auraID}-bumpkin-aura-front`;
      this.backAuraKey = `${auraID}-bumpkin-aura-back-sheet`;
      this.backAuraAnimationKey = `${auraID}-bumpkin-aura-back`;
      const backKey = this.backAuraKey;
      const frontKey = this.frontAuraKey;

      //Back-Aura
      if (container.scene.textures.exists(this.backAuraKey)) {
        const backaura = container.scene.add
          .sprite(0, -3, this.backAuraKey)
          .setOrigin(0.5);
        this.add(backaura);
        this.placeAt(backaura, 1);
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
        this.updateEffects();
      } else {
        const backauraLoader = container.scene.load.spritesheet(
          this.backAuraKey,
          `${CONFIG.PROTECTED_IMAGE_URL}/aura/back/${getWearableArtId(ITEM_IDS[auraName])}.png`,
          {
            frameWidth: 20,
            frameHeight: 19,
          },
        );

        backauraLoader.once(
          `filecomplete-spritesheet-${this.backAuraKey}`,
          () => {
            // Skip if the Bumpkin is gone, its aura changed meanwhile, or
            // the aura is already drawn. Not gated on `ready`: the outfit
            // sheet is often ready before the aura file arrives.
            if (
              !container.scene ||
              this.backAuraKey !== backKey ||
              this.backfx ||
              !container.scene.textures.exists(backKey)
            ) {
              return;
            }
            const backaura = container.scene.add
              .sprite(0, -3, this.backAuraKey as string)
              .setOrigin(0.5);
            this.add(backaura);
            this.placeAt(backaura, 1);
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
            this.updateEffects();
          },
        );
      }
      //Front-Aura
      if (container.scene.textures.exists(this.frontAuraKey)) {
        const frontaura = container.scene.add
          .sprite(0, 2, this.frontAuraKey)
          .setOrigin(0.5);
        this.add(frontaura);
        this.placeAt(frontaura, 3);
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
        this.updateEffects();
      } else {
        const frontauraLoader = container.scene.load.spritesheet(
          this.frontAuraKey,
          `${CONFIG.PROTECTED_IMAGE_URL}/aura/front/${getWearableArtId(ITEM_IDS[auraName])}.png`,
          {
            frameWidth: 20,
            frameHeight: 19,
          },
        );

        frontauraLoader.once(
          `filecomplete-spritesheet-${this.frontAuraKey}`,
          () => {
            // Skip if the Bumpkin is gone, its aura changed meanwhile, or
            // the aura is already drawn. Not gated on `ready`: the outfit
            // sheet is often ready before the aura file arrives.
            if (
              !container.scene ||
              this.frontAuraKey !== frontKey ||
              this.frontfx ||
              !container.scene.textures.exists(frontKey)
            ) {
              return;
            }
            const frontaura = container.scene.add
              .sprite(0, 2, this.frontAuraKey as string)
              .setOrigin(0.5);
            this.add(frontaura);
            this.placeAt(frontaura, 3);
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
            this.updateEffects();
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

    // Paused emitters are inactive but still need destroying [updateEffects]
    if (this.frontParticles?.scene) {
      this.frontParticles.destroy();
    }

    this.frontParticles = undefined;

    if (this.backfx?.active) {
      this.backfx.destroy();
    }

    this.backfx = undefined;

    if (this.backParticles?.scene) {
      this.backParticles.destroy();
    }

    this.backParticles = undefined;

    // An aura file still loading is no longer wanted [showAura]
    this.frontAuraKey = undefined;
    this.backAuraKey = undefined;
  }

  public faceRight() {
    if (this.sprite?.scaleX === 1) return;

    this.direction = "right";
    this.sprite?.setScale(1, 1);

    if (this.speech) {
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

    this.clearReaction();
  }

  private clearReaction() {
    this.reactionParts.forEach((part) => {
      if (part.active) part.destroy();
    });
    this.reactionParts = [];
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

    this.clearReaction();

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
      this.reactionParts.push(label);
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
    this.reactionParts.push(reaction);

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
    if (!this.hasAnimation(this.digAnimationKey)) {
      // Fetch the sheet only: the scene asks again each frame while the
      // dig lasts [BeachScene], and a late file must not start one after it
      this.withExtraSheet("dig");
      return;
    }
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
    if (!this.hasAnimation(this.drillAnimationKey)) {
      // Fetch the sheet only, as for dig()
      this.withExtraSheet("dig");
      return;
    }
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

    if (this.frontParticles?.scene) {
      this.frontParticles.emitting = true;
    }

    if (this.backParticles?.scene) {
      this.backParticles.emitting = true;
    }
  }

  /**
   * Move a child to a layer, or to the top when the container has fewer
   * children (an aura can arrive before or after the Bumpkin's sheet).
   */
  private placeAt(child: Phaser.GameObjects.GameObject, index: number) {
    this.moveTo(child, Math.min(index, this.list.length - 1));
  }

  private hasAnimation(key: string | undefined) {
    return !!key && !!this.scene?.anims.exists(key);
  }

  public isInteracting() {
    const anims = this.sprite?.anims;
    if (!anims?.isPlaying) return false;

    // Called for every Bumpkin every frame: no array per call.
    const name = anims.getName();
    return (
      name === this.waveAnimationKey ||
      name === this.cheerAnimationKey ||
      name === this.danceAnimationKey
    );
  }

  private culled = false;

  /**
   * Off screen: its sprites and aura particles stop animating, and the
   * particles (drawn outside the container) are hidden, until it is back in
   * view [BaseScene.updateRoster]. The container's own visibility is the
   * caller's.
   */
  public setCulled(culled: boolean) {
    if (this.culled === culled) return;
    this.culled = culled;

    this.list.forEach((child) => {
      if (!(child instanceof Phaser.GameObjects.Sprite)) return;
      if (culled) child.anims.pause();
      else child.anims.resume();
    });

    this.updateEffects();
  }

  get isCulled() {
    return this.culled;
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

    if (this.frontParticles?.scene) {
      this.frontParticles.emitting = false;
    }

    if (this.backParticles?.scene) {
      this.backParticles.emitting = false;
    }
  }

  public wave() {
    if (!this.scene || !this.sprite) return;

    if (!this.hasAnimation(this.waveAnimationKey)) {
      // Only once it exists: a sheet without the frames must not loop
      this.withExtraSheet("wave", () => {
        if (this.hasAnimation(this.waveAnimationKey)) this.wave();
      });
      return;
    }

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

    if (!this.hasAnimation(this.cheerAnimationKey)) {
      // Only once it exists: a sheet without the frames must not loop
      this.withExtraSheet("wave", () => {
        if (this.hasAnimation(this.cheerAnimationKey)) this.cheer();
      });
      return;
    }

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

    // Can't dance now (not drawn yet, or busy): let whatever waits on it go on
    if (!scene || !this.sprite || !key || !animation || this.isInteracting()) {
      onDone?.();
      return;
    }

    if (scene.anims.exists(animation)) {
      this.playDance(onDone);
      return;
    }

    if (scene.textures.exists(key)) {
      this.createDanceAnimation();
      this.playDance(onDone);
      return;
    }

    // Already on its way - the request that started it plays its own dance,
    // so this one is skipped rather than left waiting
    if (this.danceSheetRequested) {
      onDone?.();
      return;
    }
    this.danceSheetRequested = true;
    const base = this.spriteKey;

    const loader = scene.load.spritesheet(
      key,
      getAnimationUrl(this.drawnParts ?? this.clothing, ["dance"]),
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
      if (
        (base && dropOrphanedSheet(scene, base, key)) ||
        !this.scene ||
        !this.sprite?.active ||
        !scene.textures.exists(key)
      ) {
        onDone?.();
        return;
      }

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

    createAnimOnce(scene.anims, {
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
    if (!this.playThenIdle(this.danceAnimationKey, onDone)) onDone?.();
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
    // Can't celebrate now: let whatever waits on it go on
    if (!this.playThenIdle(this.cheerAnimationKey, onDone)) {
      onDone?.();
      return;
    }

    this.react("heart");

    const [heart] = this.reactionParts as Phaser.GameObjects.Sprite[];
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

    // Can't hop now: let whatever waits on it go on
    if (
      !this.scene ||
      !sprite ||
      !key ||
      !this.scene.anims.exists(key) ||
      this.isInteracting()
    ) {
      onDone?.();
      return;
    }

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

    const base = this.spriteKey;
    const url = getAnimationUrl(this.drawnParts ?? this.clothing, [
      "casting",
      "waiting",
      "reeling",
    ]);
    const loader = scene.load.spritesheet(key, url, {
      frameWidth: 96,
      frameHeight: 64,
    });

    loader.once(`filecomplete-spritesheet-${key}`, () => {
      if (base && dropOrphanedSheet(scene, base, key)) return;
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
      createAnimOnce(scene.anims, {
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
      createAnimOnce(scene.anims, {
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
      createAnimOnce(scene.anims, {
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

    createAnimOnce(this.scene.anims, {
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

      createAnimOnce(this.scene.anims, {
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
