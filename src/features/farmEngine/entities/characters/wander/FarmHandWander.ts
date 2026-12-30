import type Phaser from "phaser";
import { SUNNYSIDE } from "assets/sunnyside";
import type { ANIMATION } from "features/world/lib/animations";
import { queueImage, runLoader } from "../../../core/assets";
import { gridToWorld, WORLD_TILE } from "../../../core/coordinates";
import { DEPTHS } from "../../../core/depths";
import type { NPCSprite } from "../../npc/NPCSprite";
import { canJoinChat } from "./chat";
import { registerFarmHandTiles, type HeldAt } from "./drawnTiles";
import { NPC_GREETED_EVENT, type NpcGreeting } from "./events";
import { chooseActivity, type NpcSpot } from "./jobs";
import { chooseDestination, findRoute, stepIsFree } from "./route";
import {
  setOutTile,
  tileFromKey,
  tileKey,
  type Tile,
  type WalkGrid,
} from "./walkGrid";

/**
 * Placed farm hands wander the farm while you play: they stroll (preferring
 * dirt paths), take breathers, do short tasks, wave at each other in passing
 * and sometimes stop for a chat. Otherwise they keep some room between them:
 * they walk round one another, and move on when they end up side by side.
 * Purely visual — the saved coordinates never
 * change, and `stop` puts everyone back on their placed tile.
 */

type Animation = keyof typeof ANIMATION;

/** World px per second: a relaxed stroll. */
const WALK_SPEED = 22;
/** Within this many tiles, two farm hands notice each other. */
const GREET_RANGE = 2;
/** The same two farm hands don't greet again for this long. */
const GREET_COOLDOWN_MS = 90000;
/** A farm hand starts a greeting at most this often, whoever it meets. */
const GREET_REST_MS = 30000;
/** The service's wave: 14 frames at 10fps, plus a beat. */
/** How many times a walk waits for a blocked tile before giving up. */
const MAX_BLOCKED_WAITS = 3;
/** How many times a walk goes round a farm hand standing on its route. */
const MAX_DETOURS = 3;
const WAVE_MS = 1700;
/** Chance, per tile walked (not the first), of stopping for a breather. */
const BREATHER_CHANCE = 1 / 8;
/**
 * Chat bubble bottom edge, relative to the tile's top: a placed farm hand's
 * hair reaches about the tile top; the extra room clears tall hats and hair.
 */
const CHAT_BUBBLE_DY = -6;

const between = (min: number, max: number) =>
  min + Math.floor(Math.random() * (max - min + 1));

export type WanderHand = {
  sprite: NPCSprite;
  zone: Phaser.GameObjects.Zone;
  /** Its placed tile, with any saved pixel offset. */
  home: HeldAt;
  /** The saved facing, restored on `stop`. */
  flipped: boolean;
  /** Settles once the sprite is on screen. */
  ready: Promise<void>;
  /**
   * How far below its tile the sprite is drawn: the main Bumpkin sits a
   * touch lower than a farm hand.
   */
  spriteDy?: number;
  /**
   * Its click zone away from its placed tile, from the tile's top: the main
   * Bumpkin's taller home zone would take taps meant for the row above.
   */
  awayZone?: { dy: number; height: number };
  /**
   * Where it stands at home, when that isn't its tile: the Bumpkin in the
   * row in front of the house, whose `home` is the tile it steps off from.
   */
  rest?: { x: number; y: number };
};

type Hand = WanderHand & {
  id: string;
  tile: Tile;
  /** The click zone's offset from its tile's world y, at home. */
  zoneDy: number;
  /** The click zone's height at home. */
  zoneHeight: number;
  /** Set while it's off doing something; `next` waits until it's clear. */
  busy: boolean;
  mode: "idle" | "walking" | "activity" | "chat";
  /** The task animation, to pick back up after waving. */
  task?: Animation;
  /** Which way the task faces (towards its crop...), for after waving. */
  taskFaceLeft?: boolean;
  /** Where it's walking to, so nobody else picks the same tile. */
  destination?: string;
  /** The tile it's stepping into right now, so nobody else steps there too. */
  stepping?: string;
  /** Who it's walking over to chat with (no hello wave for them). */
  chatWith?: string;
  timer?: Phaser.Time.TimerEvent;
  /** What `timer` will do, so a wave can push it back. */
  pending?: () => void;
  tween?: Phaser.Tweens.Tween;
  bubble?: Phaser.GameObjects.Image;
  /** Held by hold-to-move: it stands where it is until released. */
  held?: boolean;
  /** Bumped on every halt, so stray one-off callbacks know they're stale. */
  epoch: number;
  /** The last task or visit it did, so it doesn't do it twice running. */
  lastTask?: string;
  /** The last job spot it walked to, so it doesn't go straight back. */
  lastJob?: string;
};

export class FarmHandWander {
  private hands = new Map<string, Hand>();
  /** Last greeting per pair of farm hands (scene clock). */
  private greeted = new Map<string, number>();
  /** Last greeting each farm hand started (scene clock). */
  private lastGreeting = new Map<string, number>();
  private grid: WalkGrid = {
    walkable: new Set(),
    paths: new Set(),
    jobs: new Map(),
    npcs: [],
  };
  private running = false;

  private unregisterTiles: () => void;

  constructor(private readonly scene: Phaser.Scene) {
    queueImage(scene, SUNNYSIDE.icons.expression_chat);
    void runLoader(scene);
    this.unregisterTiles = registerFarmHandTiles(scene, {
      tileOf: (id) => {
        const hand = this.hands.get(id);
        // On its placed tile it's drawn where it's saved, pixel offset and
        // all: hold-to-move can use the saved placement as it is.
        if (!hand || this.atHome(hand)) return undefined;
        const { x, y } = this.drawnAt(hand);
        return { x: x / WORLD_TILE, y: -y / WORLD_TILE };
      },
      holdStill: (id) => this.holdStill(id),
      release: (id, at) => this.release(id, at),
    });
  }

  setGrid(grid: WalkGrid) {
    this.grid = grid;
    if (!grid.walkable.size) return;
    // Something was put down where a farm hand is standing, or stepping
    // into: back home with it.
    this.hands.forEach((hand) => {
      const covered = (key: string | undefined) =>
        key !== undefined &&
        key !== tileKey(hand.home) &&
        !grid.walkable.has(key);
      if (covered(tileKey(hand.tile)) || covered(hand.stepping)) {
        this.rehome(hand);
      }
    });
  }

  /** Start or keep driving this farm hand; a different sprite for the same id replaces the old one. */
  track(id: string, wanderHand: WanderHand) {
    const existing = this.hands.get(id);
    if (existing?.sprite === wanderHand.sprite) {
      if (
        tileKey(existing.home) !== tileKey(wanderHand.home) ||
        existing.rest?.x !== wanderHand.rest?.x ||
        existing.rest?.y !== wanderHand.rest?.y
      ) {
        // Its rest spot moved (the house did) while it's out walking: it
        // walks on, and settles at the new spot when it goes home.
        const walksOn =
          !!existing.rest &&
          !!wanderHand.rest &&
          !existing.held &&
          !this.atHome(existing);
        existing.home = wanderHand.home;
        existing.rest = wanderHand.rest;
        if (!walksOn) this.rehome(existing);
      }
      return;
    }
    if (existing) this.untrack(id);

    const homeWorld = wanderHand.rest ?? gridToWorld(wanderHand.home);
    const hand: Hand = {
      ...wanderHand,
      id,
      tile: wanderHand.home,
      zoneDy: wanderHand.zone.y - homeWorld.y,
      zoneHeight: wanderHand.zone.height,
      busy: true,
      mode: "idle",
      epoch: 0,
    };
    this.hands.set(id, hand);
    // Moved onto a tile another farm hand had wandered onto: that one goes.
    this.clearHomeTile(hand);
    const epoch = hand.epoch;
    void wanderHand.ready.then(() => {
      // Halted, settled or already scheduled since: leave it be.
      if (this.hands.get(id) !== hand || hand.epoch !== epoch) return;
      if (!hand.busy || hand.timer) return;
      // Let the arrival wave finish before anyone wanders off. Not gated
      // on running: a farm hand that's stopped meanwhile must still come
      // free, so `start` picks it up.
      hand.timer = this.scene.time.delayedCall(between(3500, 7000), () => {
        hand.timer = undefined;
        if (this.hands.get(id) !== hand) return;
        hand.busy = false;
        this.next(hand);
      });
    });
  }

  untrack(id: string) {
    const hand = this.hands.get(id);
    if (!hand) return;
    this.halt(hand);
    this.hands.delete(id);
    // Whoever was standing there to chat with it carries on.
    this.hands.forEach((other) => {
      if (other.chatWith !== id) return;
      other.chatWith = undefined;
      other.bubble?.destroy();
      other.bubble = undefined;
      if (other.mode === "chat" && this.running) {
        this.idle(other, between(1000, 2000));
      }
    });
  }

  trackedIds() {
    return [...this.hands.keys()];
  }

  /** Idempotent. Every tracked farm hand starts deciding again. */
  start() {
    if (this.running) return;
    this.running = true;
    this.hands.forEach((hand) => {
      if (!hand.busy) this.next(hand);
    });
  }

  /** Idempotent. Halts every farm hand and snaps it to `home` on idle. */
  stop() {
    if (!this.running) return;
    this.running = false;
    this.hands.forEach((hand) => this.settle(hand));
  }

  destroy() {
    this.unregisterTiles();
    this.running = false;
    this.hands.forEach((hand) => this.halt(hand));
    this.hands.clear();
  }

  /** Halt and put back on its placed tile, idle, facing as saved. */
  private settle(hand: Hand) {
    this.halt(hand);
    hand.busy = false;
    hand.mode = "idle";
    hand.tile = hand.home;
    this.moveTo(hand, this.homeWorld(hand));
    hand.sprite.setFlip(hand.flipped);
    void hand.sprite.play("idle");
  }

  /** The world point of the tile the sprite is drawn on, mid-step too. */
  private drawnAt(hand: Hand) {
    const { x, y } = hand.sprite.origin();
    return { x, y: y - (hand.spriteDy ?? 0) };
  }

  /** Where it's drawn at home: its rest spot, or its placed tile. */
  private homeWorld(hand: Hand) {
    return hand.rest ?? gridToWorld(hand.home);
  }

  /** Standing on its placed tile, drawn exactly where it's saved. */
  private atHome(hand: Hand) {
    const home = this.homeWorld(hand);
    const { x, y } = this.drawnAt(hand);
    return Math.abs(x - home.x) < 0.01 && Math.abs(y - home.y) < 0.01;
  }

  /** The tile the sprite is drawn nearest to: mid-step, it's between two. */
  private drawnTile(hand: Hand): Tile {
    const { x, y } = this.drawnAt(hand);
    return { x: Math.round(x / WORLD_TILE), y: Math.round(-y / WORLD_TILE) };
  }

  /**
   * Hold-to-move is lifting this farm hand: stop it on the tile it's drawn
   * nearest to and keep it there until `release`, so the lift, its dragged
   * copy and the drop all start from the same tile. On its placed tile it
   * stays there, saved pixel offset and all.
   */
  private holdStill(id: string): HeldAt | undefined {
    const hand = this.hands.get(id);
    if (!hand || !this.isLive(hand)) return undefined;
    const home = this.atHome(hand);
    const tile: HeldAt = home ? hand.home : this.drawnTile(hand);
    this.releasePartner(hand);
    this.halt(hand);
    hand.tile = tile;
    this.moveTo(hand, home ? this.homeWorld(hand) : gridToWorld(tile));
    hand.held = true;
    hand.busy = true;
    hand.mode = "idle";
    hand.task = undefined;
    void hand.sprite.play("idle");
    return tile;
  }

  /** Hold-to-move let go: carry on after a short pause. */
  private release(id: string, at?: HeldAt) {
    const hand = this.hands.get(id);
    if (!hand?.held) return;
    hand.held = false;
    // Dropped on its placed tile, its saved spot hasn't changed, so nothing
    // else will put it back there.
    if (at && tileKey(at) === tileKey(hand.home)) {
      hand.tile = hand.home;
      this.moveTo(hand, this.homeWorld(hand));
      this.clearHomeTile(hand);
    }
    if (this.isLive(hand)) this.idle(hand, between(1500, 3000));
  }

  /**
   * Snap back to its placed tile, then carry on wandering from there. A
   * chat it was in ends for its partner too, and a farm hand wandering on
   * that tile goes home as well, so the two don't overlap.
   */
  private rehome(hand: Hand) {
    this.releasePartner(hand);
    this.settle(hand);
    if (this.running) this.idle(hand, between(2000, 4000));
    this.clearHomeTile(hand);
  }

  /**
   * Send home any other farm hand standing on, or stepping into, this one's
   * saved tile, so the two aren't drawn on top of each other. Each farm hand
   * has its own saved tile, so this can't go round in circles.
   */
  private clearHomeTile(hand: Hand) {
    const home = tileKey(hand.home);
    this.hands.forEach((other) => {
      if (other === hand || tileKey(other.home) === home) return;
      if (tileKey(other.tile) === home || other.stepping === home) {
        this.rehome(other);
      }
    });
  }

  /** End a chat this farm hand is in, for the farm hand on the other side. */
  private releasePartner(hand: Hand) {
    const partner = hand.chatWith ? this.hands.get(hand.chatWith) : undefined;
    hand.chatWith = undefined;
    if (partner?.chatWith !== hand.id) return;
    partner.chatWith = undefined;
    partner.bubble?.destroy();
    partner.bubble = undefined;
    if (partner.mode === "chat" && this.running) {
      this.idle(partner, between(1000, 2000));
    }
  }

  private halt(hand: Hand) {
    hand.epoch++;
    hand.timer?.remove();
    hand.timer = undefined;
    hand.pending = undefined;
    hand.tween?.remove();
    hand.tween = undefined;
    hand.bubble?.destroy();
    hand.bubble = undefined;
    hand.destination = undefined;
    hand.stepping = undefined;
    hand.chatWith = undefined;
    hand.task = undefined;
    hand.taskFaceLeft = undefined;
  }

  private isLive(hand: Hand) {
    return this.running && this.hands.get(hand.id) === hand;
  }

  private moveTo(hand: Hand, world: { x: number; y: number }) {
    // At a rest spot it's sorted by where it's drawn there, as before it
    // wandered: under the landscaping icon of its slot.
    const atRest = hand.rest?.x === world.x && hand.rest?.y === world.y;
    const depth =
      DEPTHS.ENTITY_BASE + world.y + (atRest ? (hand.spriteDy ?? 0) : 0);
    hand.sprite.setPosition(world.x, world.y + (hand.spriteDy ?? 0));
    hand.sprite.setBaseDepth(depth);
    const home = this.homeWorld(hand);
    const away =
      hand.awayZone && (world.x !== home.x || world.y !== home.y)
        ? hand.awayZone
        : undefined;
    const height = away?.height ?? hand.zoneHeight;
    if (hand.zone.height !== height) hand.zone.setSize(hand.zone.width, height);
    hand.zone.setPosition(world.x, world.y + (away?.dy ?? hand.zoneDy));
    hand.zone.setDepth(depth);
  }

  /** The farm hand's one timer slot: replaces whatever was scheduled. */
  private later(hand: Hand, ms: number, then: () => void) {
    hand.timer?.remove();
    hand.pending = then;
    hand.timer = this.scene.time.delayedCall(ms, () => {
      hand.timer = undefined;
      hand.pending = undefined;
      if (this.isLive(hand)) then();
    });
  }

  /** A one-off callback outside the timer slot, dropped if the farm hand was halted since. */
  private afterwards(hand: Hand, ms: number, then: () => void) {
    const epoch = hand.epoch;
    this.scene.time.delayedCall(ms, () => {
      if (this.isLive(hand) && hand.epoch === epoch) then();
    });
  }

  /** Decide what this farm hand does next. */
  private next(hand: Hand) {
    if (!this.isLive(hand) || hand.busy || hand.held) return;
    // Ended up right beside someone: move on rather than bunch up there.
    if (
      this.othersAt(hand).some((other) => isBeside(hand.tile, other)) &&
      this.tryWalk(hand)
    ) {
      return;
    }
    const roll = Math.random();
    if (roll < 0.12 && this.tryChat(hand)) return;
    if (roll < 0.5) {
      // Nowhere to walk (boxed in, or every tile taken): stand a while
      // rather than fall through to a task, so a boxed-in farm hand isn't
      // dancing most of the time.
      if (!this.tryWalk(hand)) this.idle(hand, between(3000, 7000));
      return;
    }
    if (roll < 0.75) {
      this.doTask(hand);
      return;
    }
    this.idle(hand, between(3000, 7000));
  }

  private idle(hand: Hand, ms: number) {
    hand.busy = true;
    hand.mode = "idle";
    hand.task = undefined;
    void hand.sprite.play("idle");
    // Glance around now and then.
    if (Math.random() < 0.4) hand.sprite.setFlip(Math.random() < 0.5);
    this.later(hand, ms, () => {
      hand.busy = false;
      this.next(hand);
    });
  }

  /**
   * Water the soil beside it or chat to a building's NPC, or dance or wait
   * when there's nothing. `atJob`: it walked here to do the job, so it does.
   */
  private doTask(hand: Hand, atJob = false) {
    const { task, faceLeft } = chooseActivity({
      // At a rest spot it's drawn a row above its tile: nothing there to
      // work on.
      spots: this.fromRest(hand)
        ? undefined
        : this.grid.jobs.get(tileKey(hand.tile)),
      atJob,
      random: Math.random,
      last: hand.lastTask,
    });
    if (task === "idle") {
      this.idle(hand, between(3000, 7000));
      return;
    }
    hand.lastTask = task;
    hand.busy = true;
    hand.mode = "activity";
    if (task === "visit") {
      hand.task = undefined;
      void hand.sprite.play("idle");
      this.visitTurns(hand, between(3, 4), () =>
        this.idle(hand, between(1500, 3500)),
      );
      return;
    }
    if (faceLeft !== undefined) hand.sprite.setFlip(faceLeft);
    hand.task = task;
    hand.taskFaceLeft = faceLeft;
    void hand.sprite.play(task);
    this.later(hand, between(3000, 5000), () =>
      this.idle(hand, between(2000, 4500)),
    );
  }

  private takenTiles(except: Hand) {
    const taken = new Set<string>();
    this.hands.forEach((other) => {
      if (other === except) return;
      taken.add(tileKey(other.tile));
      if (other.destination) taken.add(other.destination);
    });
    return taken;
  }

  /** Where each other farm hand stands, or is walking to. */
  private othersAt(except: Hand): Tile[] {
    return [...this.hands.values()]
      .filter((other) => other !== except)
      .map((other) =>
        other.destination ? tileFromKey(other.destination) : other.tile,
      );
  }

  /**
   * The steps to `to`. From a rest spot off its tile, the walk sets out
   * onto a free tile beside it first, the tile in front where it can.
   */
  private routeTo(
    hand: Hand,
    to: Tile,
    start = this.startTile(hand),
    grid = this.gridAround(hand),
  ): Tile[] | undefined {
    if (!start) return undefined;
    if (!this.fromRest(hand)) return findRoute(grid, start, to);
    if (tileKey(start) === tileKey(to)) return [start];
    const route = findRoute(grid, start, to);
    return route && [start, ...route];
  }

  /**
   * The grid without the tiles other farm hands are standing on, so a walk
   * goes round them: a route through one ends in a queue behind it.
   */
  private gridAround(hand: Hand): WalkGrid {
    const walkable = new Set(this.grid.walkable);
    this.hands.forEach((other) => {
      if (other !== hand && other.mode !== "walking") {
        walkable.delete(tileKey(other.tile));
      }
    });
    return { ...this.grid, walkable };
  }

  /** At a rest spot off its tile: a walk sets out onto a tile beside it. */
  private fromRest(hand: Hand) {
    return !!hand.rest && this.atHome(hand);
  }

  /**
   * The tile a walk starts from: the one it stands on, or from a rest spot,
   * the free tile it sets out onto. Undefined when that's all blocked.
   */
  private startTile(hand: Hand): Tile | undefined {
    if (!hand.rest || !this.atHome(hand)) return hand.tile;
    const taken = this.takenTiles(hand);
    this.hands.forEach((other) => {
      if (other !== hand && other.stepping) taken.add(other.stepping);
    });
    return setOutTile({
      home: hand.home,
      rest: hand.rest,
      walkable: this.grid.walkable,
      taken,
    });
  }

  private tryWalk(hand: Hand) {
    // Reachable from where the walk starts: a rest spot's set-out tile can
    // lead somewhere its home tile doesn't.
    const start = this.startTile(hand);
    if (!start) return false;
    const grid = this.gridAround(hand);
    const destination = chooseDestination({
      grid,
      home: hand.home,
      current: start,
      taken: this.takenTiles(hand),
      others: this.othersAt(hand),
      random: Math.random,
      lastJob: hand.lastJob,
      lastTask: hand.lastTask,
    });
    const route = destination && this.routeTo(hand, destination, start, grid);
    if (!destination || !route?.length) return false;
    // Get to work if it came for a job; otherwise rest a while.
    const forJob = this.grid.jobs.has(tileKey(destination));
    if (forJob) hand.lastJob = tileKey(destination);
    this.walk(hand, route, () =>
      forJob ? this.doTask(hand, true) : this.idle(hand, between(2500, 6000)),
    );
    return true;
  }

  private walk(hand: Hand, route: Tile[], arrived: () => void) {
    // Farm hands already close when the walk starts aren't "met" on it:
    // only one that comes into range later gets a wave.
    const alreadyNear = new Set(
      [...this.hands.values()]
        .filter((other) => other !== hand && this.isNear(hand, other))
        .map((other) => other.id),
    );
    // Same for building NPCs it starts out beside.
    const nearNpcs = new Set(
      this.grid.npcs
        .filter((npc) => this.isNearTile(hand.tile, npc.tile))
        .map(npcKey),
    );
    hand.busy = true;
    hand.mode = "walking";
    hand.destination = tileKey(route[route.length - 1]);
    void hand.sprite.play("walking");

    /** Stand for `ms`, then carry on from `index`. */
    const resumeAfter = (index: number, ms: number) => {
      this.later(hand, ms, () => {
        hand.mode = "walking";
        void hand.sprite.play("walking");
        step(index);
      });
    };

    let blocked = 0;
    let detours = 0;
    const step = (index: number) => {
      if (!this.isLive(hand)) return;
      if (index >= route.length) {
        hand.tween = undefined;
        hand.destination = undefined;
        arrived();
        return;
      }
      if (
        this.greetNearby(hand, alreadyNear) ||
        this.greetNpc(hand, nearNpcs)
      ) {
        resumeAfter(index, WAVE_MS + between(300, 900));
        return;
      }
      if (index > 0 && Math.random() < BREATHER_CHANCE) {
        hand.mode = "idle";
        void hand.sprite.play("idle");
        resumeAfter(index, between(1200, 3500));
        return;
      }
      const to = route[index];
      // Something was moved onto the route since it set off.
      if (this.grid.walkable.size && !this.grid.walkable.has(tileKey(to))) {
        this.giveUpWalk(hand);
        return;
      }
      const others = [...this.hands.values()].filter((other) => other !== hand);
      // Someone has stopped on the route since it set off: go round them.
      if (
        detours < MAX_DETOURS &&
        this.grid.walkable.size &&
        !stepIsFree(to, others) &&
        !this.fromRest(hand)
      ) {
        const grid = this.gridAround(hand);
        const detour = grid.walkable.has(tileKey(to))
          ? undefined
          : findRoute(grid, hand.tile, route[route.length - 1]);
        if (detour?.length) {
          detours++;
          route = [...route.slice(0, index), ...detour];
          step(index);
          return;
        }
      }
      // An empty grid is one being rebuilt after something moved: wait for
      // it, as for a farm hand in the way.
      if (!this.grid.walkable.size || !stepIsFree(to, others)) {
        // Someone's in the way: wait for them to pass, or give up and stand.
        blocked++;
        hand.mode = "idle";
        void hand.sprite.play("idle");
        if (blocked > MAX_BLOCKED_WAITS) {
          this.giveUpWalk(hand);
          return;
        }
        resumeAfter(index, between(600, 1200));
        return;
      }
      blocked = 0;
      hand.stepping = tileKey(to);
      // From a rest spot off its tile, the first step sets out from there.
      const from = this.atHome(hand)
        ? this.homeWorld(hand)
        : gridToWorld(hand.tile);
      const target = gridToWorld(to);
      if (target.x !== from.x) hand.sprite.setFlip(target.x < from.x);
      const proxy = { x: from.x, y: from.y };
      // A tile apart, or further from a rest spot: the same pace either way.
      const distance = Math.hypot(target.x - from.x, target.y - from.y);
      hand.tween = this.scene.tweens.add({
        targets: proxy,
        x: target.x,
        y: target.y,
        duration: (distance / WALK_SPEED) * 1000,
        onUpdate: () => this.moveTo(hand, proxy),
        onComplete: () => {
          hand.tween = undefined;
          hand.stepping = undefined;
          if (!this.isLive(hand)) return;
          hand.tile = to;
          step(index + 1);
        },
      });
    };
    step(0);
  }

  /**
   * Stop a walk short and stand where it is. A walk to a chat lets its
   * partner go too, or the partner would stand waiting for good.
   */
  private giveUpWalk(hand: Hand) {
    hand.destination = undefined;
    this.releasePartner(hand);
    this.idle(hand, between(2000, 4000));
  }

  private isNear(a: Hand, b: Hand) {
    return this.isNearTile(a.tile, b.tile);
  }

  private isNearTile(a: Tile, b: Tile) {
    return (
      Math.abs(a.x - b.x) <= GREET_RANGE && Math.abs(a.y - b.y) <= GREET_RANGE
    );
  }

  /**
   * A walking farm hand that passes a building's NPC (Betty at the Market,
   * the cooks...) stops, turns to it and waves, on the same terms as meeting
   * another farm hand. Not one it's on its way to visit: it'll chat there.
   * `nearNpcs` holds the ones it started out beside, until it leaves them.
   */
  private greetNpc(hand: Hand, nearNpcs: Set<string>) {
    const now = this.scene.time.now;
    const rested = now - (this.lastGreeting.get(hand.id) ?? -Infinity);
    if (rested < GREET_REST_MS) return false;
    const npc = this.grid.npcs.find((candidate) => {
      const key = npcKey(candidate);
      if (!this.isNearTile(hand.tile, candidate.tile)) {
        nearNpcs.delete(key);
        return false;
      }
      if (nearNpcs.has(key)) return false;
      const visitSpot = tileKey({
        x: candidate.tile.x,
        y: candidate.tile.y - 1,
      });
      if (hand.destination === visitSpot) return false;
      const last = this.greeted.get(`${hand.id}|${key}`);
      return last === undefined || now - last > GREET_COOLDOWN_MS;
    });
    if (!npc) return false;

    this.greeted.set(`${hand.id}|${npcKey(npc)}`, now);
    this.lastGreeting.set(hand.id, now);
    hand.mode = "idle";
    if (npc.tile.x !== hand.tile.x)
      hand.sprite.setFlip(npc.tile.x < hand.tile.x);
    void hand.sprite.wave();
    const greeting: NpcGreeting = { building: npc.building, id: npc.id };
    this.afterwards(hand, between(250, 600), () =>
      this.scene.events.emit(NPC_GREETED_EVENT, greeting),
    );
    return true;
  }

  private pairKey(a: Hand, b: Hand) {
    return [a.id, b.id].sort().join("|");
  }

  /**
   * A walking farm hand that comes within GREET_RANGE of another stops,
   * turns to it and waves. `alreadyNear` holds the ones that were close when
   * the walk began; each drops out once it is out of range, so a later
   * meeting still counts. The other waves back from standing or a task
   * (then picks the task back up); not while walking or chatting.
   */
  private greetNearby(hand: Hand, alreadyNear: Set<string>) {
    const now = this.scene.time.now;
    const rested = now - (this.lastGreeting.get(hand.id) ?? -Infinity);
    if (rested < GREET_REST_MS) return false;
    const other = [...this.hands.values()].find((candidate) => {
      if (candidate === hand || candidate.id === hand.chatWith) return false;
      if (candidate.chatWith === hand.id) return false;
      if (!this.isNear(hand, candidate)) {
        alreadyNear.delete(candidate.id);
        return false;
      }
      if (alreadyNear.has(candidate.id)) return false;
      const last = this.greeted.get(this.pairKey(hand, candidate));
      return last === undefined || now - last > GREET_COOLDOWN_MS;
    });
    if (!other) return false;

    this.greeted.set(this.pairKey(hand, other), now);
    this.lastGreeting.set(hand.id, now);
    const handOnLeft = hand.tile.x <= other.tile.x;
    hand.mode = "idle";
    if (hand.tile.x !== other.tile.x) hand.sprite.setFlip(!handOnLeft);
    void hand.sprite.wave();

    if (other.mode !== "idle" && other.mode !== "activity") return true;
    if (hand.tile.x !== other.tile.x) other.sprite.setFlip(handOnLeft);
    this.afterwards(other, between(250, 600), () => {
      // It may have set off since (its arrival pause has no timer to push
      // back): a wave now would cut its walk animation off.
      if (other.mode !== "idle" && other.mode !== "activity") return;
      const task = other.mode === "activity" ? other.task : undefined;
      void other.sprite.wave();
      if (!task) return;
      this.afterwards(other, WAVE_MS, () => {
        if (other.mode === "activity" && other.task === task) {
          // Turn back to the soil it was watering.
          if (other.taskFaceLeft !== undefined) {
            other.sprite.setFlip(other.taskFaceLeft);
          }
          void other.sprite.play(task);
        }
      });
    });
    // Don't cut the wave back off.
    const minimum = WAVE_MS + 800;
    if (other.timer && other.pending && other.timer.getRemaining() < minimum) {
      this.later(other, minimum, other.pending);
    }
    return true;
  }

  /** Walk up beside a farm hand that's standing or busy with a task, and chat. */
  private tryChat(hand: Hand) {
    const taken = this.takenTiles(hand);
    for (const partner of this.hands.values()) {
      if (partner === hand || partner.held || !canJoinChat(partner)) continue;
      const spots = [-1, 1]
        .map((dx) => ({ x: partner.tile.x + dx, y: partner.tile.y }))
        .filter(
          (tile) =>
            this.grid.walkable.has(tileKey(tile)) && !taken.has(tileKey(tile)),
        )
        // The near side first: the far side means walking round the
        // partner, who's standing there.
        .sort(
          (a, b) => Math.abs(a.x - hand.tile.x) - Math.abs(b.x - hand.tile.x),
        );
      for (const spot of spots) {
        const route = this.routeTo(hand, spot);
        if (!route) continue;
        this.chatWith(hand, partner, route);
        return true;
      }
    }
    return false;
  }

  private chatWith(hand: Hand, partner: Hand, route: Tile[]) {
    // Hold the partner where it is.
    this.halt(partner);
    partner.busy = true;
    partner.mode = "chat";
    partner.chatWith = hand.id;
    void partner.sprite.play("idle");
    hand.chatWith = partner.id;
    // On their way to chat; no hello wave first.
    this.greeted.set(this.pairKey(hand, partner), this.scene.time.now);

    const talk = () => {
      if (
        !this.isLive(partner) ||
        partner.mode !== "chat" ||
        partner.chatWith !== hand.id
      ) {
        hand.chatWith = undefined;
        this.idle(hand, between(1000, 2000));
        return;
      }
      hand.mode = "chat";
      const handOnLeft = hand.tile.x < partner.tile.x;
      hand.sprite.setFlip(!handOnLeft);
      partner.sprite.setFlip(handOnLeft);
      void hand.sprite.play("idle");
      this.chatTurns(hand, partner, between(4, 6), () => {
        hand.chatWith = undefined;
        this.idle(hand, between(1000, 2000));
        if (this.isLive(partner) && partner.chatWith === hand.id) {
          partner.chatWith = undefined;
          this.idle(partner, between(1500, 3000));
        }
      });
    };
    if (route.length) this.walk(hand, route, talk);
    else talk();
  }

  /** Alternate a chat bubble between the two speakers. */
  private chatTurns(a: Hand, b: Hand, turns: number, done: () => void) {
    a.bubble?.destroy();
    a.bubble = undefined;
    b.bubble?.destroy();
    b.bubble = undefined;
    if (
      turns <= 0 ||
      !this.isLive(b) ||
      b.mode !== "chat" ||
      b.chatWith !== a.id
    ) {
      done();
      return;
    }
    this.showBubble(turns % 2 === 0 ? a : b);
    this.later(a, between(1100, 1700), () =>
      this.chatTurns(a, b, turns - 1, done),
    );
  }

  /**
   * Talking to a building's NPC: the bubble comes and goes over the farm
   * hand, the NPC's half of the chat being the gaps between.
   */
  private visitTurns(hand: Hand, turns: number, done: () => void) {
    hand.bubble?.destroy();
    hand.bubble = undefined;
    if (turns <= 0) {
      done();
      return;
    }
    if (turns % 2 === 1) this.showBubble(hand);
    this.later(hand, between(1100, 1700), () =>
      this.visitTurns(hand, turns - 1, done),
    );
  }

  private showBubble(hand: Hand) {
    if (!this.scene.textures.exists(SUNNYSIDE.icons.expression_chat)) return;
    // Where it's drawn: at a rest spot, that's off its tile.
    const world = this.drawnAt(hand);
    hand.bubble = this.scene.add
      .image(
        world.x + WORLD_TILE / 2,
        world.y + CHAT_BUBBLE_DY,
        SUNNYSIDE.icons.expression_chat,
      )
      .setOrigin(0.5, 1)
      .setDepth(DEPTHS.ENTITY_BASE + world.y + 5);
  }
}

const npcKey = (npc: NpcSpot) => `${npc.building}#${npc.id}`;

/** On a touching tile, corners included. */
const isBeside = (a: Tile, b: Tile) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) === 1;
