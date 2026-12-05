import { NPCSpeechBubbleSprite } from "../components/NPCSpeechBubbleSprite";
import Phaser from "phaser";
import { SUNNYSIDE } from "assets/sunnyside";
import discordBoat from "assets/decorations/isle_boat.gif";
import restockBoat from "assets/decorations/restock_boat.png";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { MachineState } from "features/game/lib/gameMachine";
import type { IslandType } from "features/game/types/game";
import {
  getLandTopEdge,
  getWharfCoordinates,
} from "features/game/expansion/lib/constants";
import {
  getUpgradeRaftPosition,
  UPGRADE_RAFTS,
} from "features/game/expansion/components/IslandUpgrader";
import { getPeteHint } from "features/game/expansion/components/TravelTeaser";
import { BONUSES } from "features/game/types/bonuses";
import { NPC_WEARABLES } from "lib/npcs";
import { runLoader } from "../core/assets";
import { nativeScale } from "../core/pixelArt";
import { queueArt, resolveArtObject } from "../core/animated";
import { floatBob } from "../core/juice";
import { makeClickable } from "../core/clickable";
import { applyHoverGlow, clearHoverGlow } from "../core/hoverGlow";
import { gridToWorld } from "../core/coordinates";
import { DEPTHS } from "../core/depths";
import { EntityRenderer } from "../entities/EntityRenderer";
import { NPCSprite } from "../entities/npc/NPCSprite";
import { isRestockBoatVisible } from "../lib/restock";

/**
 * The interactive coastal cast, ported from their DOM components (parity
 * reference in brackets): Pumpkin Pete's teaser raft [TravelTeaser.tsx], the
 * restock boat [RestockBoat.tsx], the Discord boat [DiscordBoat.tsx], the
 * island-upgrade raft [IslandUpgrader.tsx] and the La Tomatina event raft
 * [LaTomatina.tsx]. Sprites and clicks are Phaser; every click opens a React
 * modal via the bridge.
 *
 * KNOWN PARITY GAPS: the Discord hull is an animated GIF (static here until
 * spritesheet art exists); Pete's speech-bubble hint text is not yet rendered
 * (chat icon shows instead) — in-world text needs the engine's speech-bubble
 * treatment, tracked in the checklist.
 */

const decorOffset = (expansionCount: number) =>
  Math.ceil((Math.sqrt(expansionCount) * 6) / 2);

type Slice = {
  landscaping: boolean;
  visiting: boolean;
  expansionCount: number;
  /** [DiscordBoat.tsx _expansions] falls back to 0, not 3. */
  discordExpansionCount: number;
  islandType: IslandType;
  discordClaimed: boolean;
  discordConnected: boolean;
  restockVisible: boolean;
  laTomatinaActive: boolean;
  peteHint: string | null;
};

export class BoatsLayer extends EntityRenderer<Slice> {
  /** Collects what a create* call builds, for its group [build]. */
  private objects: { destroy(): void }[] = [];

  /**
   * Each boat (and Pete's hint) is its own group, rebuilt only when what it
   * draws changes — any slice change used to clear and recreate the whole
   * coastal cast, so Pete blinked and the Discord boat's sail restarted.
   */
  private groups = new Map<
    string,
    { key: string; objects: { destroy(): void }[] }
  >();

  private unsubscribeRestock: (() => void) | undefined;

  // Derived from several farm-wide checks; nothing here needs to react
  // within the same frame as the tap that changed it.
  protected selectorIntervalMs = 250;

  selector(state: MachineState): Slice {
    const game = state.context.state;
    const laTomatina = game.specialEvents.current["La Tomatina"];
    const now = Date.now();

    return {
      landscaping: state.matches("landscaping"),
      visiting: state.context.visitorId !== undefined,
      expansionCount: game.inventory["Basic Land"]?.toNumber() ?? 3,
      discordExpansionCount: game.inventory["Basic Land"]?.toNumber() ?? 0,
      islandType: game.island.type,
      discordClaimed: BONUSES["discord-signup"].isClaimed(game),
      discordConnected: !!state.context.discordId,
      restockVisible: isRestockBoatVisible(game),
      laTomatinaActive:
        !!laTomatina &&
        !!laTomatina.isEligible &&
        laTomatina.startAt <= now &&
        laTomatina.endAt >= now,
      peteHint: getPeteHint(state),
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.landscaping === b.landscaping &&
    a.visiting === b.visiting &&
    a.expansionCount === b.expansionCount &&
    a.discordExpansionCount === b.discordExpansionCount &&
    a.islandType === b.islandType &&
    a.discordClaimed === b.discordClaimed &&
    a.discordConnected === b.discordConnected &&
    a.restockVisible === b.restockVisible &&
    a.laTomatinaActive === b.laTomatinaActive &&
    a.peteHint === b.peteHint;

  mount() {
    super.mount();
    // [RestockBoat.tsx] the DOM boat unmounts in the same render as the
    // Replenish tap. The layer's slice is derived lazily (selectorIntervalMs),
    // so take the boat down the moment the shipment lands instead of up to
    // 250ms later, still clickable.
    this.unsubscribeRestock = this.bridge.subscribe(
      (state) => state.context.state.shipments.restockedAt,
      () => {
        const game = this.bridge.select((state) => state.context.state);
        if (!isRestockBoatVisible(game)) this.dropRestockBoat();
      },
    );
  }

  /** [RestockBoat.tsx] returns null the moment the shipment lands. */
  private dropRestockBoat() {
    const group = this.groups.get("restock");
    if (!group) return;
    group.objects.forEach((object) => object.destroy());
    this.groups.delete("restock");
  }

  async sync(slice: Slice) {
    const token = this.beginSync();
    // Gone at once, not after the loader: a second tap would replenish twice.
    if (!slice.restockVisible) this.dropRestockBoat();
    // [Land.tsx:1302-1334] the DOM unmounts this during landscaping, and
    // [Water.tsx] renders none of these boats while visiting.
    if (slice.landscaping || slice.visiting) {
      this.clear();
      return;
    }

    const upgradeRaft = UPGRADE_RAFTS[slice.islandType];
    NPCSpeechBubbleSprite.queueAssets(this.scene);
    [
      SUNNYSIDE.decorations.raft,
      SUNNYSIDE.icons.expression_chat,
      SUNNYSIDE.decorations.treasure_chest,
      SUNNYSIDE.decorations.rewards_raft,
      restockBoat,
      discordBoat,
      ...(upgradeRaft ? [upgradeRaft] : []),
    ].forEach((texture) => queueArt(this.scene, texture));
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    const at = `${slice.expansionCount}`;
    const wanted = new Set<string>();
    const build = (name: string, key: string, create: () => void) => {
      wanted.add(name);
      const existing = this.groups.get(name);
      if (existing?.key === key) return;
      existing?.objects.forEach((object) => object.destroy());
      this.objects = [];
      create();
      this.groups.set(name, { key, objects: this.objects });
      this.objects = [];
    };

    build("teaser", at, () => this.createTravelTeaser(slice));
    if (slice.peteHint) {
      build("peteHint", `${at}|${slice.peteHint}`, () =>
        this.createPeteHint(slice),
      );
    }
    if (slice.restockVisible) {
      build("restock", at, () => this.createRestockBoat(slice));
    }
    if (!slice.discordClaimed) {
      build(
        "discord",
        `${slice.discordExpansionCount}|${slice.discordConnected}`,
        () => this.createDiscordBoat(slice),
      );
    }
    if (upgradeRaft) {
      build("upgrade", `${at}|${upgradeRaft}`, () =>
        this.createUpgradeRaft(slice, upgradeRaft),
      );
    }
    if (slice.laTomatinaActive) {
      build("laTomatina", at, () => this.createLaTomatina(slice));
    }

    for (const [name, group] of this.groups) {
      if (wanted.has(name)) continue;
      group.objects.forEach((object) => object.destroy());
      this.groups.delete(name);
    }
  }

  /** [TravelTeaser.tsx] Pete's raft east of the wharf. */
  private createTravelTeaser(slice: Slice) {
    const wharf = getWharfCoordinates(slice.expansionCount);
    const base = gridToWorld({ x: wharf.x + 13, y: wharf.y - 1.5 });
    const open = () => this.bridge.farmModal.open("travelTeaser");

    // Inner cluster offset (2, 2), raft art 37 src px wide.
    const raft = this.addImage(
      SUNNYSIDE.decorations.raft,
      base.x + 2,
      base.y + 2,
      37,
      { onClick: open },
    );

    // Pete's box: (14, -10) inside the cluster, mirrored (scaleX(-1)).
    const npc = new NPCSprite(this.scene, {
      parts: NPC_WEARABLES["pumpkin' pete"],
      x: base.x + 2 + 14,
      y: base.y + 2 - 10,
      flipX: true,
      depth: DEPTHS.WATER_DECOR,
      onClick: open,
      shadowAboveScenery: true,
    });
    void npc.create();

    this.objects.push(raft, npc);
  }

  /** [TravelTeaser.tsx] Pete's hint: a chat icon, or his speech bubble. */
  private createPeteHint(slice: Slice) {
    const wharf = getWharfCoordinates(slice.expansionCount);
    const base = gridToWorld({ x: wharf.x + 13, y: wharf.y - 1.5 });

    if (slice.peteHint === "Explore") {
      // Chat icon in the mirrored box: DOM left 8 width 10 in a 16-wide box
      // -> mirrored x = 16 - 8 - 10 = -2; y = -5.
      this.objects.push(
        this.addImage(
          SUNNYSIDE.icons.expression_chat,
          base.x + 2 + 14 - 2,
          base.y + 2 - 10 - 5,
          10,
        ),
      );
    } else if (slice.peteHint) {
      // [TravelTeaser.tsx] NPCSpeechBubble `mirrored` at top -8, left 6 of
      // Pete's flipped 16px box: its right edge lands 10px into the box and
      // it grows west, tail on the right toward Pete.
      const boxX = base.x + 2 + 14;
      const boxY = base.y + 2 - 10;
      const bubble = new NPCSpeechBubbleSprite(this.scene, {
        x: 0,
        y: boxY - 8,
        text: slice.peteHint,
        depth: DEPTHS.WATER_DECOR + 2,
        mirrored: true,
      });
      bubble.container.setX(boxX + 10 - bubble.width);
      // [NPCSpeechBubble.tsx] animate-float with animations on.
      floatBob(this.scene, bubble.container, {
        isOn: () => this.bridge.ui.get().showAnimations,
      });
      this.objects.push(bubble);
    }
  }

  /** [RestockBoat.tsx] gem-shipment boat east of Pete. */
  private createRestockBoat(slice: Slice) {
    const wharf = getWharfCoordinates(slice.expansionCount);
    const base = gridToWorld({ x: wharf.x + 17, y: wharf.y - 1.5 });
    this.objects.push(
      this.addImage(restockBoat, base.x, base.y, 68, {
        flipX: true,
        onClick: () => this.bridge.farmModal.open("restockBoat"),
        // [RestockBoat.tsx] hover:img-highlight.
        glow: true,
      }),
    );
  }

  /** [DiscordBoat.tsx] Wobble's gift boat sailing north of the land. */
  private createDiscordBoat(slice: Slice) {
    // [DiscordBoat.tsx] `left-0` + translateX(650px) inside Water's wrapper,
    // which is the 0x0 box at the land's centre, so x is measured from 0.
    const baseX = 650 / PIXEL_SCALE;
    const topY = -(16 * (getLandTopEdge(slice.discordExpansionCount) + 1) + 46);

    const container = this.scene.add
      .container(baseX, topY)
      .setDepth(DEPTHS.WATER_DECOR);

    // The animated hull is queued under its strip's key [queueArt].
    const hull = (
      resolveArtObject(this.scene, undefined, discordBoat) ??
      this.scene.add.image(0, 0, discordBoat)
    ).setOrigin(0, 0);
    nativeScale(hull, 104);
    const chat = this.scene.add
      .image(78, -4, SUNNYSIDE.icons.expression_chat)
      .setOrigin(0, 0);
    nativeScale(chat, 10);
    const chest = this.scene.add
      .image(43, -6, SUNNYSIDE.decorations.treasure_chest)
      .setOrigin(0, 0);
    nativeScale(chest, 16);
    container.add([hull, chat, chest]);

    // [DiscordBoat.tsx] the clickable div has no height of its own: the
    // target is the union of its children's boxes — the hull (104x46), the
    // chat icon and the chest (both poking above the hull) and Wobble's
    // 16x32 NPC box. The container's local origin is its top-left, and
    // Phaser offsets hit points by the display origin (half the size).
    const boxes = [
      new Phaser.Geom.Rectangle(0, 0, hull.displayWidth, hull.displayHeight),
      new Phaser.Geom.Rectangle(78, -4, chat.displayWidth, chat.displayHeight),
      new Phaser.Geom.Rectangle(
        43,
        -6,
        chest.displayWidth,
        chest.displayHeight,
      ),
      new Phaser.Geom.Rectangle(58, 3, 16, 32),
    ];
    const size = { width: 104, height: 52 };
    container.setSize(size.width, size.height);
    container.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(0, 0, size.width, size.height),
      hitAreaCallback: (_area: unknown, x: number, y: number) =>
        boxes.some((box) =>
          box.contains(x - size.width / 2, y - size.height / 2),
        ),
      useHandCursor: true,
    });
    makeClickable(this.scene, container, () =>
      this.bridge.openModal("DISCORD"),
    );

    const npc = new NPCSprite(this.scene, {
      parts: NPC_WEARABLES.wobble,
      x: 58,
      y: 3,
      depth: DEPTHS.WATER_DECOR,
      container,
      shadowAboveScenery: true,
    });
    // [DiscordBoat.tsx] DOM order is hull, chat, Wobble, chest: the chest
    // paints over Wobble, who is only added once his sheet has loaded.
    void npc.create().then(() => {
      if (chest.active) container.bringToTop(chest);
    });

    // CSS `boating`: sail translateX(-850px -> 1800px) over 100s, looping,
    // until the gift is ready to claim (connected but unclaimed).
    const isReady = slice.discordConnected && !slice.discordClaimed;
    let tween: Phaser.Tweens.Tween | undefined;
    if (!isReady) {
      // The keyframes' transform REPLACES the inline translateX(650px), so
      // the sail runs from left -850 to left +1800 CSS px, not from the rest
      // spot.
      container.x = -850 / PIXEL_SCALE;
      tween = this.scene.tweens.add({
        targets: container,
        x: 1800 / PIXEL_SCALE,
        duration: 100_000,
        repeat: -1,
        ease: "Linear",
      });
    }

    this.objects.push(npc, {
      destroy: () => {
        tween?.remove();
        container.destroy();
      },
    });
  }

  /** [IslandUpgrader.tsx] Grubnuk's upgrade raft. */
  private createUpgradeRaft(slice: Slice, raftTexture: string) {
    const position = getUpgradeRaftPosition(
      slice.islandType,
      slice.expansionCount,
    );
    const base = gridToWorld({
      x: position.x + decorOffset(slice.expansionCount),
      y: position.y,
    });
    const open = () => this.bridge.farmModal.open("islandUpgrader");

    // [IslandUpgrader.tsx] one clickable div with hover:img-highlight wraps
    // the raft AND Grubnuk: hovering either lights both.
    const npc = new NPCSprite(this.scene, {
      parts: NPC_WEARABLES.grubnuk,
      x: base.x + 2 + 24,
      y: base.y + 2 + 16,
      flipX: true,
      depth: DEPTHS.WATER_DECOR,
      shadowAboveScenery: true,
    });
    const raft = this.addImage(raftTexture, base.x + 2, base.y + 2, 62, {
      glow: true,
      onClick: open,
      onHoverChange: (hovered) => {
        const body = npc.body();
        if (!body) return;
        if (hovered) applyHoverGlow(this.scene, body);
        else clearHoverGlow(body);
      },
    });
    void npc.create().then(() => {
      const body = npc.body();
      if (!body || !raft.active) return;
      makeClickable(this.scene, body, open, {
        glow: () => body,
        onHoverChange: (hovered) => {
          if (hovered) applyHoverGlow(this.scene, raft);
          else clearHoverGlow(raft);
        },
      });
    });

    this.objects.push(raft, npc);
  }

  /** [LaTomatina.tsx + Water.tsx placement] special-event rewards raft. */
  private createLaTomatina(slice: Slice) {
    const offset = decorOffset(slice.expansionCount);
    const base = gridToWorld({ x: -5 - offset, y: 2 });
    const open = () => this.bridge.farmModal.open("laTomatina");

    const raft = this.addImage(
      SUNNYSIDE.decorations.rewards_raft,
      base.x - 24,
      base.y - 16,
      60,
      { onClick: open },
    );
    const npc = new NPCSprite(this.scene, {
      parts: {
        hat: "Feather Hat",
        body: "Infernal Bumpkin Potion",
        shirt: "Club Polo",
        hair: "Basic Hair",
        pants: "Wise Slacks",
        tool: "Auction Megaphone",
        shoes: "Black Farmer Boots",
        background: "Farm Background",
      },
      x: base.x + 8,
      y: base.y - 20,
      depth: DEPTHS.WATER_DECOR,
      onClick: open,
      // [NPC.tsx idle-small] the shadow is baked into the art, on the deck.
      shadowAboveScenery: true,
    });
    void npc.create();

    this.objects.push(raft, npc);
  }

  private addImage(
    texture: string,
    x: number,
    y: number,
    widthSourcePx: number,
    options: {
      flipX?: boolean;
      onClick?: () => void;
      /** [hover:img-highlight] light the art on hover. */
      glow?: boolean;
      onHoverChange?: (hovered: boolean) => void;
    } = {},
  ) {
    // Animated art (the Discord boat hull) becomes a looping Sprite; a
    // missing texture still yields Phaser's placeholder Image, as before.
    const image =
      resolveArtObject(this.scene, undefined, texture) ??
      this.scene.add.image(x, y, texture);
    image
      .setPosition(x, y)
      .setOrigin(0, 0)
      .setDepth(DEPTHS.WATER_DECOR)
      .setFlipX(!!options.flipX);
    nativeScale(image, widthSourcePx);
    if (options.onClick) {
      makeClickable(this.scene, image, options.onClick, {
        glow: options.glow ? () => image : undefined,
        onHoverChange: options.onHoverChange,
      });
    }
    return image;
  }

  private clear() {
    this.groups.forEach((group) =>
      group.objects.forEach((object) => object.destroy()),
    );
    this.groups.clear();
  }

  protected onDestroy() {
    this.unsubscribeRestock?.();
    this.unsubscribeRestock = undefined;
    this.clear();
  }
}
