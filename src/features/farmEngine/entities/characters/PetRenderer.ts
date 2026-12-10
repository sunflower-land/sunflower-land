import { EMPTY_RECORD } from "../../bridge/subscriptions";
import hungerIcon from "assets/food/chicken_drumstick.png";
import { RequestBubbleSprite } from "../../components/RequestBubbleSprite";
import type Phaser from "phaser";
import petEgg from "assets/icons/pet_nft_egg.png";
import { SUNNYSIDE } from "assets/sunnyside";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState } from "features/game/types/game";
import type { PetName, PetNFT, Pet } from "features/game/types/pets";
import {
  isPetNapping,
  isPetNeglected,
  isPetOfTypeFed,
  isPetNFTRevealed,
} from "features/game/types/pets";
import { COLLECTIBLES_DIMENSIONS } from "features/game/types/craftables";
import { PIXEL_SCALE } from "features/game/lib/constants";
import {
  getPetImage,
  isPetExcludedByMissingPetHouse,
  isPetHungry,
  petImageDomain,
  PETS_STYLES,
  PET_STATE_IMAGES,
} from "features/island/pets/lib/petShared";
import { isHelpComplete } from "features/game/types/monuments";
import { addHelpDisc, queueHelpDiscAssets } from "../../components/HelpDisc";
import { yieldText } from "../../components/YieldFloat";
import { queueImage, queueSpritesheet, runLoader } from "../../core/assets";
import {
  queueArt,
  resolveArtObject,
  type ArtObject,
} from "../../core/animated";
import { animatedArtFor } from "../../core/animatedArt";
import {
  decodeAnimatedArt,
  runtimeAnimatedArtFor,
} from "../../core/runtimeAnimatedArt";
import { collectiblesAt } from "../collectibles/CollectibleRenderer";
import { makeClickable } from "../../core/clickable";
import { gridRectToWorld } from "../../core/coordinates";
import { rowDepth } from "../../core/depths";
import { registerMovableArt } from "../../core/movableArt";
import { EntityRenderer } from "../EntityRenderer";

/**
 * [PetSprite.tsx z-10] the hunger bubble paints above every collectible, so
 * it sits in the band over the entities (as animal request bubbles do,
 * AnimalHouseRenderer) instead of at the pet's own row.
 */
const HUNGER_BUBBLE_LIFT = 2_000;

/**
 * Pets [island/pets/*]: NFT pets from state.pets.nfts (placement + data in
 * one), and common pets whose PLACEMENT is a collectible entry but whose
 * behaviour data lives in state.pets.common. CollectibleRenderer skips pet
 * names — this renderer owns both kinds so the napping/neglected art +
 * click logic is shared.
 *
 * NFT art: the DOM's own CDN webps, decoded in the browser [core/
 * runtimeAnimatedArt.ts] — the idle loop when awake, the sleeping loop when
 * napping/neglected/type-fed — shown as their still first frame (awake: the
 * 44×44 idle sheet) until decoded; the egg before reveal.
 * Common art: PET_STATE_IMAGES happy/asleep + PET_PIXEL_STYLES offsets.
 *
 * Clicks port LandPetNFT/LandPet: neglected -> pet.neglected, napping ->
 * pet.pet, else the PetModal via the bridge. Visiting ports VisitingPet /
 * VisitingPetNFT: a click (or the help disc) helps while the pet can still be
 * helped. DEFERRED: walking anim.
 */

type Slice = {
  nfts: NonNullable<NonNullable<GameState["pets"]>["nfts"]>;
  common: NonNullable<NonNullable<GameState["pets"]>["common"]>;
  collectibles: GameState["collectibles"];
  /** [VisitingPet.tsx _hasHelpedPet / isPetExcludedByMissingPetHouse] */
  visiting: boolean;
  hasVisitorState: boolean;
  hasHelpedPlayerToday: boolean;
  buildings: GameState["buildings"];
  petHouse: GameState["petHouse"];
};

const NFT_FRAME = 44;
const NFT_SHEET_STEPS = 26;

/** [PetSprite.tsx NFT_ICON_POSITIONS] tailwind raw-CSS-px -> src px (÷2.625). */
const NFT_ICON_POSITIONS: Record<
  string,
  {
    nap: { top: number; left: number };
    neglected: { top: number; left: number };
  }
> = {
  Dragon: { nap: { top: 8, left: 8 }, neglected: { top: 4, left: 16 } },
  Phoenix: { nap: { top: 16, left: 16 }, neglected: { top: 4, left: 16 } },
  Griffin: { nap: { top: 20, left: 16 }, neglected: { top: 4, left: 16 } },
  Ram: { nap: { top: 6, left: 6 }, neglected: { top: 6, left: 6 } },
  Warthog: { nap: { top: 20, left: 16 }, neglected: { top: 4, left: 8 } },
  Wolf: { nap: { top: 20, left: 8 }, neglected: { top: 6, left: 6 } },
  Bear: { nap: { top: 20, left: 12 }, neglected: { top: 4, left: 8 } },
};

export const isCommonPetName = (name: string): name is PetName =>
  name in PET_STATE_IMAGES;

type Entry = {
  /** The placement box (the click zone can be the art instead). */
  box: { x: number; y: number; width: number; height: number };
  /** Static image OR a looping sprite from a converted strip [core/animated.ts]. */
  art?: ArtObject;
  sheet?: Phaser.GameObjects.Sprite;
  icon?: Phaser.GameObjects.Image;
  /** [PetSprite.tsx] "not fed today" food bubble. */
  hunger?: RequestBubbleSprite;
  discs?: Phaser.GameObjects.Image[];
  zone: Phaser.GameObjects.Zone;
  /** Zone-space rects that take the click (common pets: tile + art). */
  hitRects?: { x: number; y: number; w: number; h: number }[];
  hitShaped?: boolean;
  /**
   * What the icon, bubble and discs were drawn for. The ten-second pass
   * re-runs every refresh; one whose key is unchanged keeps its objects
   * instead of destroying and recreating them.
   */
  iconKey?: string;
  hungerKey?: string;
  discKey?: string;
};

/** [PetSprite.tsx] the drumstick renders 18 css px wide in the bubble. */
const HUNGER_ICON_WIDTH = 18 / 2.625;
/** Bubble width: 5 + 2 border slices, content pulled 3px into the tail. */
const HUNGER_BUBBLE_WIDTH = 5 + 2 - 3 + HUNGER_ICON_WIDTH;

export class PetRenderer extends EntityRenderer<Slice> {
  private entries = new Map<string, Entry>();

  selector(state: MachineState): Slice {
    const game = state.context.state;
    return {
      nfts: game.pets?.nfts ?? EMPTY_RECORD,
      common: game.pets?.common ?? EMPTY_RECORD,
      collectibles: collectiblesAt(game, this.scene.location),
      visiting: state.context.visitorId !== undefined,
      hasVisitorState: !!state.context.visitorState,
      hasHelpedPlayerToday: !!state.context.hasHelpedPlayerToday,
      buildings: game.buildings,
      petHouse: game.petHouse,
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.nfts === b.nfts &&
    a.common === b.common &&
    a.collectibles === b.collectibles &&
    a.visiting === b.visiting &&
    a.hasVisitorState === b.hasVisitorState &&
    a.hasHelpedPlayerToday === b.hasHelpedPlayerToday &&
    a.buildings === b.buildings &&
    a.petHouse === b.petHouse;

  private nftSheetUrl(id: number) {
    return `https://${petImageDomain}.sunflower-land.com/sheets/${id}.webp`;
  }

  private placedNfts(slice: Slice) {
    return Object.entries(slice.nfts).filter(
      ([, pet]) =>
        // [LandPetNFT.tsx / VisitingPetNFT.tsx] a pet without traits renders
        // nothing.
        !!pet.traits &&
        !!pet.coordinates &&
        (this.scene.location === "farm"
          ? !pet.location || pet.location === "farm"
          : pet.location === this.scene.location),
    ) as [string, PetNFT][];
  }

  /** placedCommons for the last (collectibles, common) pair. */
  private commonsMemo:
    | {
        collectibles: Slice["collectibles"];
        common: Slice["common"];
        visiting: boolean;
        out: ReturnType<PetRenderer["placedCommons"]>;
      }
    | undefined;

  /**
   * placedCommons walks every placed collectible. The one-second pass asks
   * again with the same objects, so keep the last answer.
   */
  private commonPlacements(slice: Slice) {
    const memo = this.commonsMemo;
    if (
      memo &&
      memo.collectibles === slice.collectibles &&
      memo.common === slice.common &&
      memo.visiting === slice.visiting
    ) {
      return memo.out;
    }
    const out = this.placedCommons(slice);
    this.commonsMemo = {
      collectibles: slice.collectibles,
      common: slice.common,
      visiting: slice.visiting,
      out,
    };
    return out;
  }

  private placedCommons(slice: Slice) {
    const out: {
      name: PetName;
      id: string;
      coordinates: { x: number; y: number };
      flipped?: boolean;
    }[] = [];
    for (const [name, items] of Object.entries(slice.collectibles)) {
      if (!isCommonPetName(name)) continue;
      // [LandPet.tsx] a placed pet with no behaviour data renders nothing;
      // [VisitingPet.tsx] a visitor still sees it (just without the disc).
      if (!slice.common[name] && !slice.visiting) continue;
      (items ?? []).forEach((item) => {
        if (item.coordinates) {
          out.push({
            name,
            id: item.id,
            coordinates: item.coordinates,
            flipped: item.flipped,
          });
        }
      });
    }
    return out;
  }

  async sync(slice: Slice) {
    this.movingUnsubscribe ??= this.bridge.landscapingMoving.subscribe(() =>
      this.applyMovingVisibility(),
    );
    this.unregisterMovable ??= registerMovableArt(this.scene, (name, id) => {
      const entry =
        name === "Pet"
          ? this.entries.get(`nft#${id}`)
          : this.entries.get(`common#${name}#${id}`);
      return entry ? [entry.art, entry.sheet, entry.icon] : undefined;
    });
    const token = this.beginSync();
    const now = Date.now();
    const nfts = this.placedNfts(slice);
    const commons = this.commonPlacements(slice);

    queueImage(this.scene, petEgg);
    queueImage(this.scene, SUNNYSIDE.icons.expression_stress);
    queueImage(this.scene, SUNNYSIDE.icons.sleeping);
    queueImage(this.scene, hungerIcon);
    RequestBubbleSprite.queueAssets(this.scene);
    queueHelpDiscAssets(this.scene);
    for (const [id] of nfts) {
      const numeric = Number(id);
      if (!isPetNFTRevealed(numeric, now)) continue;
      queueSpritesheet(this.scene, this.nftSheetUrl(numeric), {
        frameWidth: NFT_FRAME,
        frameHeight: NFT_FRAME,
      });
      queueArt(this.scene, getPetImage("asleep", numeric));
    }
    for (const { name } of commons) {
      queueArt(this.scene, PET_STATE_IMAGES[name].happy);
      queueArt(this.scene, PET_STATE_IMAGES[name].asleep);
    }
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    const liveKeys = new Set([
      ...nfts.map(([id]) => `nft#${id}`),
      ...commons.map(({ name, id }) => `common#${name}#${id}`),
    ]);
    for (const [key, entry] of this.entries) {
      if (liveKeys.has(key)) continue;
      this.destroyEntry(entry);
      this.entries.delete(key);
    }

    for (const [id, pet] of nfts) this.renderNft(id, pet, now);
    for (const placement of commons) {
      this.renderCommon(placement, slice.common[placement.name], now);
    }
  }

  /** [LandPetNFT.tsx + PetSprite.tsx] 44×44 sprite centred in the 2×2 box. */
  private renderNft(id: string, pet: PetNFT, now: number) {
    const key = `nft#${id}`;
    const numeric = Number(id);
    const box = gridRectToWorld(pet.coordinates!, { width: 2, height: 2 });
    const depth = rowDepth(box.y, "pets");

    const spriteX = box.x + box.width / 2 - NFT_FRAME / 2;
    const spriteY = box.y + box.height + 3.05; // bottom -8 css px

    // [PetSprite.tsx] only the 44×44 img clicks, not the 2×2 box.
    const entry = this.ensureEntry(
      key,
      box,
      () => this.onNftClick(id),
      () => this.canHelp(numeric, pet.visitedAt),
      {
        x: spriteX,
        y: spriteY - NFT_FRAME,
        width: NFT_FRAME,
        height: NFT_FRAME,
      },
    );

    const revealed = isPetNFTRevealed(numeric, now);
    const napping = isPetNapping(pet, now);
    const neglected = isPetNeglected(pet, now);
    const typeFed = pet.traits
      ? isPetOfTypeFed({
          nftPets: this.game().pets?.nfts ?? {},
          petType: pet.traits.type,
          id: numeric,
          now,
        })
      : false;
    const asleep = neglected || napping || typeFed;
    // [PetSprite.tsx] getPetImage: the idle or sleeping webp, egg unrevealed.
    const petArt = revealed
      ? getPetImage(asleep ? "asleep" : "happy", numeric)
      : petEgg;
    if (revealed && !animatedArtFor(petArt) && !runtimeAnimatedArtFor(petArt)) {
      void decodeAnimatedArt(petArt).then((art) => {
        if (art) this.rerenderNft(id);
      });
    }

    entry.sheet?.setVisible(false);
    entry.art?.setVisible(false);

    if (
      revealed &&
      !asleep &&
      !runtimeAnimatedArtFor(petArt) &&
      this.scene.textures.exists(this.nftSheetUrl(numeric))
    ) {
      if (!entry.sheet) {
        const url = this.nftSheetUrl(numeric);
        const animKey = `${url}-idle`;
        if (!this.scene.anims.exists(animKey)) {
          this.scene.anims.create({
            key: animKey,
            frames: this.scene.anims.generateFrameNumbers(url, {
              start: 0,
              end: Math.min(8, NFT_SHEET_STEPS - 1),
            }),
            frameRate: 8,
            repeat: -1,
          });
        }
        entry.sheet = this.scene.add.sprite(0, 0, url).setOrigin(0, 1);
        entry.sheet.play(animKey);
      }
      entry.sheet.setVisible(true);
      entry.sheet.setPosition(spriteX, spriteY);
      entry.sheet.setDepth(depth);
      // [PetSprite.tsx] scaleX(-1) when flipped in landscaping.
      entry.sheet.setFlipX(!!pet.flipped);
    } else {
      const texture =
        revealed && !asleep && !runtimeAnimatedArtFor(petArt)
          ? getPetImage("asleep", numeric)
          : petArt;
      entry.art = resolveArtObject(this.scene, entry.art, texture);
      if (!entry.art) return;
      entry.art.setVisible(true);
      entry.art.setOrigin(0, 1);
      entry.art.setScale(NFT_FRAME / entry.art.width);
      entry.art.setPosition(spriteX, spriteY);
      entry.art.setDepth(depth);
      entry.art.setFlipX(!!pet.flipped);
    }

    this.refreshIcon(entry, {
      neglected: neglected || typeFed,
      napping: napping && !typeFed,
      x: spriteX,
      y: spriteY - NFT_FRAME,
      positions: pet.traits ? NFT_ICON_POSITIONS[pet.traits.type] : undefined,
      depth: depth + 1,
      mirrorIn: pet.flipped ? NFT_FRAME : undefined,
    });
    this.refreshHunger(entry, {
      hungry: !asleep && isPetHungry(pet, now),
      centreX: spriteX + NFT_FRAME / 2,
      top: spriteY - NFT_FRAME,
      depth: depth + HUNGER_BUBBLE_LIFT,
      // [PetSprite.tsx] the bubble sits in the scaleX(-1) wrapper.
      mirrored: !!pet.flipped,
    });
    // [VisitingPetNFT.tsx] a -top-4 -right-4 (16 CSS px) wrapper around a
    // 20px disc with mr-2 (8 CSS px), itself nudged top -4 / right -4.
    this.refreshHelpDisc(
      entry,
      {
        x: box.x + box.width + 16 / PIXEL_SCALE - 8 / PIXEL_SCALE + 4 - 20,
        y: box.y - 16 / PIXEL_SCALE - 4,
      },
      depth,
      this.canHelp(numeric, pet.visitedAt),
      () => this.onNftClick(id),
    );
  }

  /**
   * [VisitingPet.tsx / VisitingPetNFT.tsx canHelp] not helped yet (this pet,
   * or anyone today) and not shut out by a missing Pet House.
   */
  private canHelp(pet: PetName | number, visitedAt: number | undefined) {
    const machine = this.bridge.select((state) => state);
    const hasHelped = machine.context.visitorState
      ? !!visitedAt || !!machine.context.hasHelpedPlayerToday
      : false;
    return (
      !hasHelped &&
      !isPetExcludedByMissingPetHouse({ pet, game: machine.context.state })
    );
  }

  /** Redraw one NFT pet, e.g. once its art has been decoded. */
  private rerenderNft(id: string) {
    if (!this.entries.has(`nft#${id}`)) return;
    const pet = this.game().pets?.nfts?.[Number(id)];
    if (!pet?.coordinates) return;
    this.renderNft(id, pet, Date.now());
  }

  /** [VisitingPet.tsx] disc while this pet still needs help on a visit. */
  private refreshHelpDisc(
    entry: Entry,
    at: { x: number; y: number },
    depth: number,
    needsHelp: boolean,
    onClick: () => void,
  ) {
    const visiting = this.bridge.select(
      (state) => state.context.visitorId !== undefined,
    );
    const key = visiting && needsHelp ? `${at.x}|${at.y}|${depth}` : undefined;
    if (entry.discs?.length && key !== undefined && key === entry.discKey) {
      // Drag hiding [applyMovingVisibility] is undone by a re-sync.
      entry.discs.forEach((disc) => disc.setVisible(true));
      return;
    }
    entry.discs?.forEach((disc) => disc.destroy());
    entry.discs = undefined;
    entry.discKey = key;
    if (key === undefined) return;
    entry.discs = addHelpDisc(this.scene, at, depth + 2, onClick);
  }

  /** [LandPet.tsx + PetSprite.tsx PET_PIXEL_STYLES] */
  private renderCommon(
    placement: {
      name: PetName;
      id: string;
      coordinates: { x: number; y: number };
      flipped?: boolean;
    },
    pet: Pet | undefined,
    now: number,
  ) {
    const key = `common#${placement.name}#${placement.id}`;
    const dims = COLLECTIBLES_DIMENSIONS[placement.name] ?? {
      width: 1,
      height: 1,
    };
    const box = gridRectToWorld(placement.coordinates, dims);
    const depth = rowDepth(box.y, "pets");

    const entry = this.ensureEntry(
      key,
      box,
      () => this.onCommonClick(placement.name, key),
      () =>
        this.canHelp(
          placement.name,
          this.game().pets?.common?.[placement.name]?.visitedAt,
        ),
    );

    const napping = isPetNapping(pet, now);
    const neglected = isPetNeglected(pet, now);
    const asleep = napping || neglected;
    const texture = asleep
      ? PET_STATE_IMAGES[placement.name].asleep
      : PET_STATE_IMAGES[placement.name].happy;

    const style = PETS_STYLES[placement.name];
    const artX = box.x + (style?.left ?? 0);
    const artY = box.y + box.height - (style?.bottom ?? 16);
    entry.art = resolveArtObject(this.scene, entry.art, texture);
    if (entry.art) {
      entry.art.setVisible(true);
      entry.art.setOrigin(0, 0);
      entry.art.setScale((style?.width ?? 16) / entry.art.width);
      // [styles.css `.flipped img`] a flipped collectible mirrors each of
      // its images in place; nothing moves.
      entry.art.setFlipX(!!placement.flipped);
      entry.art.setPosition(artX, artY);
      entry.art.setDepth(depth);
      // [LandPet.tsx] the img overflows its 16px wrapper and still takes the
      // click, so the zone covers the drawn art as well as the box. Bulls
      // and horses stand well above their 1x1 tile.
      const left = Math.min(box.x, artX);
      const top = Math.min(box.y, artY);
      const right = Math.max(box.x + box.width, artX + entry.art.displayWidth);
      const bottom = Math.max(
        box.y + box.height,
        artY + entry.art.displayHeight,
      );
      entry.zone.setPosition(left, top);
      entry.zone.setSize(right - left, bottom - top);
      // Only the tile and the art take the click, not the empty corners of
      // their bounding box: a tree beside a sleeping Oxen keeps its taps.
      entry.hitRects = [
        { x: box.x - left, y: box.y - top, w: box.width, h: box.height },
        {
          x: artX - left,
          y: artY - top,
          w: entry.art.displayWidth,
          h: entry.art.displayHeight,
        },
      ];
      if (entry.zone.input && !entry.hitShaped) {
        entry.hitShaped = true;
        // Phaser passes local (zone-space) coordinates.
        entry.zone.input.hitAreaCallback = (
          _area: unknown,
          x: number,
          y: number,
        ) => {
          return (entry.hitRects ?? []).some(
            (rect) =>
              x >= rect.x &&
              x < rect.x + rect.w &&
              y >= rect.y &&
              y < rect.y + rect.h,
          );
        };
      }
    }

    this.refreshIcon(entry, {
      neglected,
      napping: napping && !neglected,
      x: artX,
      y: artY,
      positions: undefined, // commons: -8 css px both axes
      depth: depth + 1,
      flipInPlace: !!placement.flipped,
    });
    this.refreshHunger(entry, {
      hungry: !!pet && !asleep && isPetHungry(pet, now),
      centreX: artX + (style?.width ?? 16) / 2,
      top: artY,
      depth: depth + HUNGER_BUBBLE_LIFT,
      iconMirrored: !!placement.flipped,
    });
    // [VisitingPet.tsx] the disc wrapper follows the absolute sprite in flow
    // (the 16px box's top-left), as `relative -top-8 -right-4` (32 / 16 CSS
    // px). No pet data, no disc.
    this.refreshHelpDisc(
      entry,
      { x: box.x + 16 / PIXEL_SCALE, y: box.y - 32 / PIXEL_SCALE },
      depth,
      !!pet && this.canHelp(placement.name, pet.visitedAt),
      () => this.onCommonClick(placement.name, key),
    );
  }

  private refreshIcon(
    entry: Entry,
    options: {
      neglected: boolean;
      napping: boolean;
      x: number;
      y: number;
      positions?: {
        nap: { top: number; left: number };
        neglected: { top: number; left: number };
      };
      depth: number;
      /**
       * Width of the pet's box when it is flipped: the icon mirrors with the
       * pet so it stays by its head [PetSprite.tsx].
       */
      mirrorIn?: number;
      /** [styles.css `.flipped img`] mirror the icon itself, in place. */
      flipInPlace?: boolean;
    },
  ) {
    const { neglected, napping } = options;
    const key =
      neglected || napping
        ? [
            neglected,
            options.x,
            options.y,
            options.depth,
            options.mirrorIn,
            options.flipInPlace,
            options.positions?.[neglected ? "neglected" : "nap"].top,
            options.positions?.[neglected ? "neglected" : "nap"].left,
          ].join("|")
        : undefined;
    if (entry.icon && key !== undefined && key === entry.iconKey) {
      // Drag hiding [applyMovingVisibility] is undone by a re-sync.
      entry.icon.setVisible(true);
      return;
    }
    entry.icon?.destroy();
    entry.icon = undefined;
    entry.iconKey = undefined;
    if (key === undefined) return;

    const texture = neglected
      ? SUNNYSIDE.icons.expression_stress
      : SUNNYSIDE.icons.sleeping;
    if (!this.scene.textures.exists(texture)) return;
    const width = neglected ? 6.86 : 9.14;
    const cssPos = options.positions
      ? neglected
        ? options.positions.neglected
        : options.positions.nap
      : { top: -8, left: -8 };
    const left = cssPos.left / 2.625;
    const icon = this.scene.add
      .image(
        options.x +
          (options.mirrorIn !== undefined
            ? options.mirrorIn - left - width
            : left),
        options.y + cssPos.top / 2.625,
        texture,
      )
      .setOrigin(0, 0)
      .setDepth(options.depth);
    icon.setScale(width / icon.width);
    icon.setFlipX(!!options.flipInPlace);
    entry.icon = icon;
    entry.iconKey = key;
  }

  /**
   * [PetSprite.tsx] a pet that hasn't been fed today asks with a food
   * bubble, centred 11px above its box. Own farm only — the DOM's visiting
   * pets never pass `isHungry`.
   */
  private refreshHunger(
    entry: Entry,
    options: {
      hungry: boolean;
      centreX: number;
      top: number;
      depth: number;
      mirrored?: boolean;
      iconMirrored?: boolean;
    },
  ) {
    const visiting = this.bridge.select(
      (state) => state.context.visitorId !== undefined,
    );
    const key =
      options.hungry && !visiting
        ? `${options.centreX}|${options.top}|${options.depth}|${!!options.mirrored}|${!!options.iconMirrored}`
        : undefined;
    if (entry.hunger && key !== undefined && key === entry.hungerKey) return;
    entry.hunger?.destroy();
    entry.hunger = undefined;
    entry.hungerKey = key;
    if (key === undefined) return;
    entry.hunger = new RequestBubbleSprite(this.scene, {
      x: options.centreX - HUNGER_BUBBLE_WIDTH / 2,
      y: options.top - 11,
      icon: hungerIcon,
      iconWidth: HUNGER_ICON_WIDTH,
      depth: options.depth,
    });
    entry.hunger.setMirrored(!!options.mirrored);
    entry.hunger.setIconMirrored(!!options.iconMirrored);
  }

  private ensureEntry(
    key: string,
    box: { x: number; y: number; width: number; height: number },
    onClick: () => void,
    /** [PetSprite clickable] on a visit, highlight only a helpable pet. */
    canHelp: () => boolean,
    hit: { x: number; y: number; width: number; height: number } = box,
  ): Entry {
    let entry = this.entries.get(key);
    if (!entry) {
      const zone = this.scene.add
        .zone(0, 0, hit.width, hit.height)
        .setOrigin(0, 0);
      makeClickable(this.scene, zone, onClick, {
        visitClickable: true,
        glow: () => {
          if (this.scene.visitingActive && !canHelp()) return undefined;
          const live = this.entries.get(key);
          return live?.sheet?.visible ? live.sheet : live?.art;
        },
      });
      entry = { zone, box };
      this.entries.set(key, entry);
    }
    entry.box = box;
    entry.zone.setPosition(hit.x, hit.y);
    entry.zone.setSize(hit.width, hit.height);
    // Depth-parity rule: input follows depth — an unset (0) zone depth
    // swallows clicks for every entity placed below row 0.
    entry.zone.setDepth(rowDepth(box.y, "pets"));
    return entry;
  }

  /** [VisitingPetNFT.tsx / VisitingPet.tsx] */
  private visitingHelp(petId: PetName | number) {
    const machine = this.bridge.select((state) => state);
    this.bridge.dispatch({
      type: "pet.visitingPets",
      pet: petId,
      totalHelpedToday: machine.context.totalHelpedToday ?? 0,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    if (isHelpComplete({ game: this.game() })) {
      this.bridge.farmModal.open("farmHelped");
    }
  }

  /** [LandPetNFT.tsx handleClick] */
  private onNftClick(id: string) {
    const now = Date.now();
    const game = this.game();
    const pet = game.pets?.nfts?.[Number(id)];
    if (!pet) return;
    if (this.bridge.select((state) => state.context.visitorId !== undefined)) {
      if (this.canVisitHelp(Number(id), pet.visitedAt)) {
        this.visitingHelp(Number(id));
      }
      return;
    }
    const typeFed = pet.traits
      ? isPetOfTypeFed({
          nftPets: game.pets?.nfts ?? {},
          petType: pet.traits.type,
          id: Number(id),
          now,
        })
      : false;
    if (isPetNeglected(pet, now) && !typeFed) {
      this.bridge.dispatch("pet.neglected", { petId: Number(id) });
      this.playXpFloat(`nft#${id}`, -500);
      return;
    }
    if (isPetNapping(pet, now) && !typeFed) {
      this.bridge.dispatch("pet.pet", { petId: Number(id) });
      this.playXpFloat(`nft#${id}`, 10);
      return;
    }
    if (isPetNFTRevealed(Number(id), now) && pet.traits) {
      this.bridge.farmModal.open("pet", { nftId: Number(id) });
    }
  }

  /** [VisitingPet.tsx handlePetClick] pet data, a visitor, and canHelp. */
  private canVisitHelp(pet: PetName | number, visitedAt: number | undefined) {
    const hasVisitorState = this.bridge.select(
      (state) => !!state.context.visitorState,
    );
    return hasVisitorState && this.canHelp(pet, visitedAt);
  }

  /** [LandPet.tsx handleClick] */
  private onCommonClick(name: PetName, key: string) {
    const now = Date.now();
    const pet = this.game().pets?.common?.[name];
    if (this.bridge.select((state) => state.context.visitorId !== undefined)) {
      if (pet && this.canVisitHelp(name, pet.visitedAt)) {
        this.visitingHelp(name);
      }
      return;
    }
    if (isPetNeglected(pet, now)) {
      this.bridge.dispatch("pet.neglected", { petId: name });
      this.playXpFloat(key, -500);
      return;
    }
    if (isPetNapping(pet, now)) {
      this.bridge.dispatch("pet.pet", { petId: name });
      this.playXpFloat(key, 10);
      return;
    }
    this.bridge.farmModal.open("pet", { commonName: name });
  }

  private game() {
    return this.bridge.select((state) => state.context.state);
  }

  /**
   * Every clock-driven state the pets show (revealed, napping, neglected,
   * fed by type, hungry). [LandPetNFT.tsx / LandPet.tsx] read these off a
   * live 1s clock, so the tick re-checks them each second and redraws only
   * when one flips.
   */
  private timedState(slice: Slice, now: number) {
    const parts: string[] = [];
    for (const [id, pet] of this.placedNfts(slice)) {
      const numeric = Number(id);
      const typeFed = pet.traits
        ? isPetOfTypeFed({
            nftPets: slice.nfts,
            petType: pet.traits.type,
            id: numeric,
            now,
          })
        : false;
      parts.push(
        [
          id,
          isPetNFTRevealed(numeric, now),
          isPetNapping(pet, now),
          isPetNeglected(pet, now),
          typeFed,
          isPetHungry(pet, now),
        ].join(":"),
      );
    }
    for (const { name } of this.commonPlacements(slice)) {
      const pet = slice.common[name];
      parts.push(
        [
          name,
          isPetNapping(pet, now),
          isPetNeglected(pet, now),
          !!pet && isPetHungry(pet, now),
        ].join(":"),
      );
    }
    return parts.join("|");
  }

  private lastTimedState: string | undefined;

  update(_time: number, delta: number) {
    if (!this.secondElapsed(delta)) return;
    const slice = this.bridge.select((state) => this.selector(state));
    const timed = this.timedState(slice, Date.now());
    if (timed === this.lastTimedState) return;
    this.lastTimedState = timed;
    void this.sync(slice);
  }

  /**
   * [LandPet.tsx] the "+10XP" / "-500XP" popup over the pet after petting or
   * marking neglect — green for the treat, red for the scolding. Its
   * Transition (not gated on the animations setting): centred at -top-2,
   * rising 16 CSS px as it fades in over 200ms, gone at 1s with a 100ms fade.
   */
  private playXpFloat(key: string, xp: number) {
    // [LandPetNFT.tsx] the popup is a child of the clicked pet: match its
    // entry exactly (a prefix found nft#12 for nft#1).
    const entry = this.entries.get(key);
    if (!entry) return;
    const { x, y, width } = entry.box;
    const top = y - 8 / PIXEL_SCALE;
    const label = yieldText(
      this.scene,
      x + width / 2,
      `${xp > 0 ? "+" : "-"}${Math.abs(xp)}XP`,
      xp > 0 ? "#71e358" : "#ff0000",
      top + 16 / PIXEL_SCALE,
    )
      .setOrigin(0.5, 0)
      .setDepth(y + 100_000)
      .setAlpha(0);
    this.scene.tweens.add({ targets: label, alpha: 1, y: top, duration: 200 });
    this.scene.time.delayedCall(1000, () => {
      if (!label.active) return;
      this.scene.tweens.add({
        targets: label,
        alpha: 0,
        duration: 100,
        onComplete: () => label.destroy(),
      });
    });
  }

  /** [MovableComponent] hide the moving pet — the drag preview is the pet. */
  private applyMovingVisibility() {
    const moving = this.bridge.landscapingMoving.get();
    for (const [key, entry] of this.entries) {
      const hidden =
        !!moving?.dragging &&
        (key === `nft#${moving.id}` ||
          key === `common#${moving.name}#${moving.id}`);
      entry.art?.setVisible(!hidden && (entry.art.visible || hidden));
      if (hidden) {
        entry.art?.setVisible(false);
        entry.sheet?.setVisible(false);
        entry.icon?.setVisible(false);
        entry.discs?.forEach((disc) => disc.setVisible(false));
      } else if (this.hiddenKeys.has(key)) {
        // Re-render restores the correct art/sheet visibility split.
        void this.sync(this.bridge.select((state) => this.selector(state)));
      }
      if (hidden) this.hiddenKeys.add(key);
      else this.hiddenKeys.delete(key);
    }
  }

  private hiddenKeys = new Set<string>();
  private movingUnsubscribe?: () => void;
  private unregisterMovable?: () => void;

  private destroyEntry(entry: Entry) {
    entry.zone.destroy();
    entry.art?.destroy();
    entry.sheet?.destroy();
    entry.icon?.destroy();
    entry.hunger?.destroy();
    entry.discs?.forEach((disc) => disc.destroy());
  }

  protected onDestroy() {
    this.movingUnsubscribe?.();
    this.unregisterMovable?.();
    this.entries.forEach((entry) => this.destroyEntry(entry));
    this.entries.clear();
  }
}
