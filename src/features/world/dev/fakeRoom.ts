/**
 * Art-mode only: a stand-in for the multiplayer room, filled with a synthetic
 * crowd (see `syntheticCrowd.ts`), so a world scene can be measured with
 * hundreds of players and no server.
 *
 * It implements the part of the room the world code reads: `sessionId`,
 * `name`, `send`, `leave`, `onLeave`, `onMessage`, `removeAllListeners`, and a
 * `state` whose collections behave like the received ones (`players`, `pets`,
 * `buds` and `dogs` as maps with `get` / `forEach` / `size`; `messages`,
 * `reactions`, `microInteractions`, `actions` and `trades` as lists with
 * `onAdd`). Player objects are mutated in place, the way received state is.
 *
 * Players and pets also have the received items' `onChange(listener)`, fired
 * after each change, so the scenes' event-driven roster runs as it does
 * against a real room.
 *
 * Positions change on a 50 ms tick with half the walkers moving on each tick,
 * so every walker moves every 100 ms: the rate other clients send positions.
 */
import type { Room } from "colyseus.js";
import { CONFIG } from "lib/config";
import type { Bumpkin, FactionName } from "features/game/types/game";
import type { PlazaRoomState } from "../types/Room";
import type { SceneId } from "../mmoMachine";
import { PLAZA_STATUE_SPAWN_TILES, SPAWNS } from "../lib/spawn";
import {
  type Bounds,
  type CrowdMember,
  type CrowdOptions,
  type Point,
  buildCrowd,
  createRandom,
  parseCrowdOptions,
  stepCrowd,
} from "./syntheticCrowd";

type Listener<T> = (item: T, key: string) => void;

type ChangeListeners = Set<() => void>;
const CHANGE_LISTENERS = Symbol("changeListeners");

/**
 * Give a plain object the `onChange(listener)` a received item has. The
 * method is not enumerable, so spreading the object copies only its data.
 */
export function withChangeListeners<T extends object>(data: T): T {
  const listeners: ChangeListeners = new Set();
  Object.defineProperty(data, CHANGE_LISTENERS, { value: listeners });
  Object.defineProperty(data, "onChange", {
    value: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
  return data;
}

/** Fire an object's change listeners, as a received patch does. */
export function notifyChange(data: object) {
  (data as { [CHANGE_LISTENERS]?: ChangeListeners })[CHANGE_LISTENERS]?.forEach(
    (listener) => listener(),
  );
}

/** Map-like collection with the read API the scenes use. */
export class FakeMapSchema<T> {
  private items = new Map<string, T>();
  private addListeners = new Set<Listener<T>>();
  private removeListeners = new Set<Listener<T>>();

  get size() {
    return this.items.size;
  }

  get(key: string) {
    return this.items.get(key);
  }

  has(key: string) {
    return this.items.has(key);
  }

  set(key: string, value: T) {
    const isNew = !this.items.has(key);
    this.items.set(key, value);
    if (isNew) this.addListeners.forEach((listener) => listener(value, key));
    return this;
  }

  delete(key: string) {
    const value = this.items.get(key);
    const deleted = this.items.delete(key);
    if (deleted && value !== undefined)
      this.removeListeners.forEach((listener) => listener(value, key));
    return deleted;
  }

  forEach(callback: (value: T, key: string) => void) {
    this.items.forEach((value, key) => callback(value, key));
  }

  keys() {
    return this.items.keys();
  }

  values() {
    return this.items.values();
  }

  entries() {
    return this.items.entries();
  }

  [Symbol.iterator]() {
    return this.items.entries();
  }

  onAdd(listener: Listener<T>, triggerAll = true) {
    this.addListeners.add(listener);
    if (triggerAll) this.items.forEach((value, key) => listener(value, key));
    return () => this.addListeners.delete(listener);
  }

  onRemove(listener: Listener<T>) {
    this.removeListeners.add(listener);
    return () => this.removeListeners.delete(listener);
  }
}

/** List-like collection with `onAdd`, like the received message lists. */
export class FakeArraySchema<T> {
  private items: T[] = [];
  private addListeners = new Set<Listener<T>>();
  /** Received lists are capped by the sender; keep this one bounded too. */
  constructor(private readonly limit = 100) {}

  get length() {
    return this.items.length;
  }

  at(index: number) {
    return this.items.at(index);
  }

  push(item: T) {
    this.items.push(item);
    if (this.items.length > this.limit) this.items.shift();
    const key = String(this.items.length - 1);
    this.addListeners.forEach((listener) => listener(item, key));
    return this.items.length;
  }

  forEach(callback: (item: T, index: number) => void) {
    this.items.forEach(callback);
  }

  filter(predicate: (item: T) => boolean) {
    return this.items.filter(predicate);
  }

  map<U>(callback: (item: T) => U) {
    return this.items.map(callback);
  }

  find(predicate: (item: T) => boolean) {
    return this.items.find(predicate);
  }

  [Symbol.iterator]() {
    return this.items[Symbol.iterator]();
  }

  onAdd(listener: Listener<T>, triggerAll = true) {
    this.addListeners.add(listener);
    if (triggerAll)
      this.items.forEach((item, index) => listener(item, String(index)));
    return () => this.addListeners.delete(listener);
  }

  onRemove() {
    return () => undefined;
  }
}

/** A received player, as plain data. */
export interface FakePlayer {
  username: string;
  farmId: number;
  faction?: FactionName;
  x: number;
  y: number;
  experience: number;
  tick: number;
  clothing: CrowdMember["clothing"] & { updatedAt: number };
  npc: undefined;
  sceneId: SceneId;
  inputQueue: [];
}

interface FakePet {
  sessionId: string;
  farmId: number;
  x: number;
  y: number;
  id: number;
  name: string;
  type: string;
  sceneId: SceneId;
}

const TICK_MS = 50;
const PHASES = 2;
/** World px per second; the local player's walking speed. */
const WALK_SPEED = 50;
const LOCAL_SESSION_ID = "synthetic-local";
const CROWD_FARM_ID_START = 9_000_000;

const CHAT_LINES = [
  "hello!",
  "anyone trading?",
  "nice outfit",
  "gm",
  "where is the bank?",
  "lol",
  "wanna race?",
];

/** The scene the rig and the crowd read: whichever world scene is running. */
type SceneLike = {
  scene: { key: string };
  map?: { widthInPixels: number; heightInPixels: number };
};

const activeWorldScene = () =>
  (window as unknown as { __worldScene?: SceneLike }).__worldScene;

const sceneCentre = (sceneId: SceneId, bounds: Bounds): Point => {
  if (sceneId === "plaza") {
    // The middle of the statue spawn block.
    const tiles = PLAZA_STATUE_SPAWN_TILES;
    const x = tiles.reduce((sum, tile) => sum + tile.x, 0) / tiles.length;
    const y = tiles.reduce((sum, tile) => sum + tile.y, 0) / tiles.length;
    return { x: x * 16 + 8, y: y * 16 + 8 };
  }

  const spawn = SPAWNS(Number.MAX_SAFE_INTEGER)[sceneId]?.default;
  return (
    spawn ?? {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    }
  );
};

export class SyntheticCrowdRoom {
  public readonly sessionId = LOCAL_SESSION_ID;
  public readonly id = "synthetic-crowd";
  public readonly roomId = "synthetic-crowd";
  public readonly name = "synthetic_crowd";
  public readonly synthetic = true;

  public readonly state = {
    mapWidth: 0,
    mapHeight: 0,
    serverTime: 0,
    players: new FakeMapSchema<FakePlayer>(),
    buds: new FakeMapSchema<unknown>(),
    pets: new FakeMapSchema<FakePet>(),
    dogs: new FakeMapSchema<unknown>(),
    messages: new FakeArraySchema<unknown>(),
    reactions: new FakeArraySchema<unknown>(),
    trades: new FakeArraySchema<unknown>(),
    microInteractions: new FakeArraySchema<unknown>(),
    actions: new FakeArraySchema<unknown>(),
    giantFlower: {},
  };

  /** Filled once the crowd's scene is running and its map size is known. */
  public crowd: CrowdMember[] = [];
  public bounds: Bounds | undefined;
  public centre: Point | undefined;
  /** performance.now() when the crowd was added to the state. */
  public spawnedAt: number | undefined;
  public readonly crowdScene: SceneId;

  private timer: ReturnType<typeof setInterval> | undefined;
  private phase = 0;
  private chatBudget = 0;
  private readonly random: () => number;
  private leaveListeners = new Set<(code: number) => void>();

  constructor(
    public readonly options: CrowdOptions,
    local: {
      sceneId: SceneId;
      bumpkin: Bumpkin;
      username?: string;
      farmId: number;
      faction?: FactionName;
      experience: number;
    },
  ) {
    this.crowdScene = options.scene ?? local.sceneId;
    this.random = createRandom(options.seed + 1);

    const spawn = SPAWNS(local.experience)[local.sceneId]?.default ?? {
      x: 0,
      y: 0,
    };
    this.state.players.set(
      LOCAL_SESSION_ID,
      withChangeListeners<FakePlayer>({
        username: local.username ?? "",
        farmId: local.farmId,
        faction: local.faction,
        x: spawn.x,
        y: spawn.y,
        experience: local.experience,
        tick: 0,
        clothing: { ...local.bumpkin.equipped, updatedAt: 0 },
        npc: undefined,
        sceneId: local.sceneId,
        inputQueue: [],
      }),
    );

    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  /** The crowd waits for its scene so it can fill that scene's map. */
  private spawnCrowd() {
    const scene = activeWorldScene();
    if (!scene || scene.scene.key !== this.crowdScene || !scene.map) return;
    const { widthInPixels: width, heightInPixels: height } = scene.map;
    if (!width || !height) return;

    this.bounds = { x: 0, y: 0, width, height };
    this.centre = sceneCentre(this.crowdScene, this.bounds);
    this.state.mapWidth = width;
    this.state.mapHeight = height;
    this.crowd = buildCrowd({
      options: this.options,
      bounds: this.bounds,
      centre: this.centre,
    });

    this.crowd.forEach((member) => {
      const sessionId = `crowd-${member.index}`;
      this.state.players.set(
        sessionId,
        withChangeListeners<FakePlayer>({
          username: `crowd_${member.index}`,
          farmId: CROWD_FARM_ID_START + member.index,
          faction: member.faction,
          x: member.x,
          y: member.y,
          experience: 10_000,
          tick: 0,
          clothing: { ...member.clothing, updatedAt: 0 },
          npc: undefined,
          sceneId: this.crowdScene,
          inputQueue: [],
        }),
      );

      if (member.pet) {
        this.state.pets.set(
          sessionId,
          withChangeListeners<FakePet>({
            sessionId,
            farmId: CROWD_FARM_ID_START + member.index,
            x: member.x - 12,
            y: member.y + 2,
            id: member.pet.id,
            name: `pet_${member.index}`,
            type: member.pet.type,
            sceneId: this.crowdScene,
          }),
        );
      }
    });

    this.spawnedAt = performance.now();
  }

  private tick() {
    if (!this.spawnedAt) {
      this.spawnCrowd();
      return;
    }
    if (!this.bounds || !this.centre) return;

    stepCrowd({
      crowd: this.crowd,
      dtMs: TICK_MS * PHASES,
      speed: WALK_SPEED,
      bounds: this.bounds,
      centre: this.centre,
      layout: this.options.layout,
      random: this.random,
      phase: this.phase,
      phases: PHASES,
    });

    for (const member of this.crowd) {
      if (!member.moving || member.index % PHASES !== this.phase) continue;
      const sessionId = `crowd-${member.index}`;
      const player = this.state.players.get(sessionId);
      if (!player) continue;
      player.x = member.x;
      player.y = member.y;
      player.tick++;
      notifyChange(player);

      const pet = member.pet ? this.state.pets.get(sessionId) : undefined;
      if (pet) {
        pet.x = member.x - 12;
        pet.y = member.y + 2;
        notifyChange(pet);
      }
    }
    this.phase = (this.phase + 1) % PHASES;

    if (this.options.chatPerSecond > 0 && this.crowd.length) {
      this.chatBudget += (this.options.chatPerSecond * TICK_MS) / 1000;
      while (this.chatBudget >= 1) {
        this.chatBudget--;
        const member =
          this.crowd[Math.floor(this.random() * this.crowd.length)];
        this.state.messages.push({
          text: CHAT_LINES[Math.floor(this.random() * CHAT_LINES.length)],
          sessionId: `crowd-${member.index}`,
          farmId: CROWD_FARM_ID_START + member.index,
          username: `crowd_${member.index}`,
          sceneId: this.crowdScene,
          sentAt: Date.now(),
        });
      }
    }
  }

  /** What the local client sends: position, scene, outfit, name. */
  send(type: string | number, message?: Record<string, unknown>) {
    if (type !== 0 || !message) return;
    const local = this.state.players.get(LOCAL_SESSION_ID);
    if (!local) return;
    if (typeof message.x === "number") local.x = message.x;
    if (typeof message.y === "number") local.y = message.y;
    if (typeof message.sceneId === "string")
      local.sceneId = message.sceneId as SceneId;
    if (typeof message.username === "string") local.username = message.username;
    if (message.clothing && typeof message.clothing === "object")
      local.clothing = {
        ...(message.clothing as FakePlayer["clothing"]),
        updatedAt: Date.now(),
      };
    notifyChange(local);
  }

  /** Synthetic players spawned so far (0 until the crowd's scene runs). */
  get crowdSize() {
    return this.crowd.length;
  }

  async leave() {
    this.stop();
    const devWindow = window as unknown as { __worldCrowd?: unknown };
    if (devWindow.__worldCrowd === this) devWindow.__worldCrowd = undefined;
    this.leaveListeners.forEach((listener) => listener(1000));
    return 1000;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  onLeave(listener: (code: number) => void) {
    this.leaveListeners.add(listener);
    return () => this.leaveListeners.delete(listener);
  }

  onMessage() {
    return () => undefined;
  }

  onError() {
    return () => undefined;
  }

  onStateChange() {
    return () => undefined;
  }

  removeAllListeners() {
    this.leaveListeners.clear();
  }
}

/**
 * The synthetic room when this is an art-mode build (no API) AND the URL asks
 * for a crowd, otherwise undefined. A build that talks to the API never
 * creates one, whatever the URL says.
 */
export function createSyntheticCrowdRoom(context: {
  sceneId: SceneId;
  bumpkin: Bumpkin;
  username?: string;
  farmId: number;
  faction?: FactionName;
  experience: number;
}): Room<PlazaRoomState> | undefined {
  if (CONFIG.API_URL) return undefined;
  if (typeof window === "undefined") return undefined;

  const options = parseCrowdOptions(window.location.search);
  if (!options) return undefined;

  const previous = (window as unknown as { __worldCrowd?: SyntheticCrowdRoom })
    .__worldCrowd;
  previous?.stop();

  const room = new SyntheticCrowdRoom(options, context);
  (window as unknown as { __worldCrowd?: SyntheticCrowdRoom }).__worldCrowd =
    room;

  return room as unknown as Room<PlazaRoomState>;
}
