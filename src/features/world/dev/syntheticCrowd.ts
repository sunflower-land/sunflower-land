/**
 * Synthetic crowd: the pure half of the art-mode crowd simulator used to
 * measure world scenes with hundreds of players and no server.
 *
 * This file only builds and moves a list of fake players. `fakeRoom.ts`
 * wraps the list in an object shaped like the room the client normally
 * receives, so the scenes run their usual code path. Nothing here is reachable
 * outside an art-mode build (see `createSyntheticCrowdRoom`).
 *
 * Query params (real query string, before the `#`):
 *
 * - `crowd=N`        number of fake players (required, 1..2000)
 * - `unique=0..1`    share of distinct outfits (1 = every player different)
 * - `moving=0..1`    share of players walking around
 * - `aura=0..1`      share of outfits wearing an aura
 * - `pets=0..1`      share of players with an NFT pet following them
 * - `factions=0..1`  share of players in a faction (coloured names)
 * - `chat=N`         chat messages per second across the crowd
 * - `layout=spread|cluster`  even spread over the map, or packed round the spawn
 * - `seed=N`         PRNG seed, so two runs build the same crowd
 * - `crowdScene=id`  scene the crowd stands in (defaults to the scene joined)
 */
import {
  BUMPKIN_ITEM_PART,
  type BumpkinAura,
  type BumpkinItem,
} from "features/game/types/bumpkin";
import type { FactionName } from "features/game/types/game";
import { PET_NFT_TYPES, type PetNFTType } from "features/game/types/pets";
import { type BumpkinParts, tokenUriBuilder } from "lib/utils/tokenUriBuilder";
import type { SceneId } from "../mmoMachine";

export type CrowdLayout = "spread" | "cluster";

export interface CrowdOptions {
  count: number;
  unique: number;
  moving: number;
  aura: number;
  pets: number;
  factions: number;
  chatPerSecond: number;
  layout: CrowdLayout;
  seed: number;
  scene: SceneId | undefined;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface CrowdMember {
  index: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  /** Time left standing still before picking the next target. */
  pauseMs: number;
  moving: boolean;
  clothing: BumpkinParts;
  faction?: FactionName;
  pet?: { id: number; type: PetNFTType };
}

const MAX_CROWD = 2000;
/** Chat messages a second, at most: far past any real room. */
const MAX_CHAT_PER_SECOND = 100;
/** How far from the map edge players stay. */
const EDGE_MARGIN = 16;
/** Spread of the cluster layout (standard deviation, world px). */
const CLUSTER_SIGMA = 40;
/** No clustered player lands further than this from the centre. */
const CLUSTER_MAX_RADIUS = 180;
/** Longest stop between two walks. */
const MAX_PAUSE_MS = 2000;

const FACTIONS: FactionName[] = [
  "sunflorians",
  "bumpkins",
  "goblins",
  "nightshades",
];

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const readShare = (params: URLSearchParams, name: string, fallback: number) => {
  const raw = params.get(name);
  if (raw === null || raw === "") return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? clamp01(value) : fallback;
};

/** Crowd settings from a query string, or undefined when the crowd is off. */
export function parseCrowdOptions(search: string): CrowdOptions | undefined {
  const params = new URLSearchParams(search);
  const count = Math.floor(Number(params.get("crowd")));
  if (!Number.isFinite(count) || count < 1) return undefined;

  const seed = Math.floor(Number(params.get("seed") ?? 1));
  const chat = Number(params.get("chat") ?? 0);

  return {
    count: Math.min(count, MAX_CROWD),
    unique: readShare(params, "unique", 1),
    moving: readShare(params, "moving", 0),
    aura: readShare(params, "aura", 0),
    pets: readShare(params, "pets", 0),
    factions: readShare(params, "factions", 0.25),
    chatPerSecond:
      Number.isFinite(chat) && chat > 0
        ? Math.min(chat, MAX_CHAT_PER_SECOND)
        : 0,
    layout: params.get("layout") === "cluster" ? "cluster" : "spread",
    seed: Number.isFinite(seed) ? seed : 1,
    scene: (params.get("crowdScene") as SceneId | null) ?? undefined,
  };
}

/** mulberry32: small, fast, seedable. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(list: readonly T[], random: () => number): T =>
  list[Math.floor(random() * list.length)];

const itemsFor = (part: string) =>
  (Object.keys(BUMPKIN_ITEM_PART) as BumpkinItem[]).filter(
    (item) => BUMPKIN_ITEM_PART[item] === part,
  );

let slotCache: Record<string, BumpkinItem[]> | undefined;
const slots = () => {
  if (!slotCache) {
    slotCache = {
      body: itemsFor("body"),
      hair: itemsFor("hair"),
      shirt: itemsFor("shirt"),
      pants: itemsFor("pants"),
      shoes: itemsFor("shoes"),
      hat: itemsFor("hat"),
      tool: itemsFor("tool"),
      aura: itemsFor("aura"),
    };
  }
  return slotCache;
};

/**
 * `distinct` different outfits built from real wearables, so the animation
 * service returns real sheets. The first `aura` share of them wear an aura.
 */
export function buildOutfits({
  distinct,
  aura,
  random,
}: {
  distinct: number;
  aura: number;
  random: () => number;
}): BumpkinParts[] {
  const s = slots();
  const withAura = Math.round(distinct * aura);
  const seen = new Set<string>();
  const outfits: BumpkinParts[] = [];

  let attempts = 0;
  while (outfits.length < distinct && attempts < distinct * 50) {
    attempts++;
    const outfit = {
      body: pick(s.body, random),
      hair: pick(s.hair, random),
      shirt: pick(s.shirt, random),
      pants: pick(s.pants, random),
      shoes: pick(s.shoes, random),
      ...(random() < 0.5 ? { hat: pick(s.hat, random) } : {}),
      ...(random() < 0.3 ? { tool: pick(s.tool, random) } : {}),
      ...(outfits.length < withAura
        ? { aura: pick(s.aura, random) as BumpkinAura }
        : {}),
    } as BumpkinParts;

    const key = tokenUriBuilder(outfit);
    if (seen.has(key)) continue;
    seen.add(key);
    outfits.push(outfit);
  }

  return outfits;
}

/** A shuffled list of indices, the first `share` of which get a trait. */
const chosen = (count: number, share: number, random: () => number) => {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return new Set(order.slice(0, Math.round(count * share)));
};

const gaussian = (random: () => number) => {
  const u = Math.max(random(), 1e-9);
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

const inside = (bounds: Bounds, point: Point): Point => ({
  x: Math.min(
    bounds.x + bounds.width - EDGE_MARGIN,
    Math.max(bounds.x + EDGE_MARGIN, point.x),
  ),
  y: Math.min(
    bounds.y + bounds.height - EDGE_MARGIN,
    Math.max(bounds.y + EDGE_MARGIN, point.y),
  ),
});

/** A spot for a player: anywhere on the map, or near the centre. */
export function randomSpot({
  layout,
  bounds,
  centre,
  random,
}: {
  layout: CrowdLayout;
  bounds: Bounds;
  centre: Point;
  random: () => number;
}): Point {
  if (layout === "cluster") {
    let dx = gaussian(random) * CLUSTER_SIGMA;
    let dy = gaussian(random) * CLUSTER_SIGMA;
    const distance = Math.hypot(dx, dy);
    if (distance > CLUSTER_MAX_RADIUS) {
      dx = (dx / distance) * CLUSTER_MAX_RADIUS;
      dy = (dy / distance) * CLUSTER_MAX_RADIUS;
    }
    return inside(bounds, { x: centre.x + dx, y: centre.y + dy });
  }

  return inside(bounds, {
    x: bounds.x + random() * bounds.width,
    y: bounds.y + random() * bounds.height,
  });
}

export function buildCrowd({
  options,
  bounds,
  centre,
}: {
  options: CrowdOptions;
  bounds: Bounds;
  centre: Point;
}): CrowdMember[] {
  const random = createRandom(options.seed);
  const distinct = Math.min(
    options.count,
    Math.max(1, Math.round(options.count * options.unique)),
  );
  const outfits = buildOutfits({ distinct, aura: options.aura, random });
  const movers = chosen(options.count, options.moving, random);
  const withPets = chosen(options.count, options.pets, random);
  const inFaction = chosen(options.count, options.factions, random);

  return Array.from({ length: options.count }, (_, index) => {
    const spot = randomSpot({ layout: options.layout, bounds, centre, random });
    const target = randomSpot({
      layout: options.layout,
      bounds,
      centre,
      random,
    });
    return {
      index,
      x: spot.x,
      y: spot.y,
      targetX: target.x,
      targetY: target.y,
      pauseMs: random() * MAX_PAUSE_MS,
      moving: movers.has(index),
      clothing: outfits[index % outfits.length],
      faction: inFaction.has(index) ? pick(FACTIONS, random) : undefined,
      pet: withPets.has(index)
        ? { id: 1 + (index % 500), type: pick(PET_NFT_TYPES, random) }
        : undefined,
    };
  });
}

/**
 * Advance the walkers by `dtMs`. A walker heads for its target at `speed`
 * px/s, stops for up to two seconds when it arrives, then picks a new one.
 * Only members whose index is in `phase` (index % phases) move this step,
 * which spreads updates across ticks the way room patches arrive.
 */
export function stepCrowd({
  crowd,
  dtMs,
  speed,
  bounds,
  centre,
  layout,
  random,
  phase = 0,
  phases = 1,
}: {
  crowd: CrowdMember[];
  dtMs: number;
  speed: number;
  bounds: Bounds;
  centre: Point;
  layout: CrowdLayout;
  random: () => number;
  phase?: number;
  phases?: number;
}) {
  for (const member of crowd) {
    if (!member.moving) continue;
    if (phases > 1 && member.index % phases !== phase) continue;

    if (member.pauseMs > 0) {
      member.pauseMs -= dtMs;
      continue;
    }

    const dx = member.targetX - member.x;
    const dy = member.targetY - member.y;
    const distance = Math.hypot(dx, dy);
    const stride = (speed * dtMs) / 1000;

    if (distance <= stride) {
      member.x = member.targetX;
      member.y = member.targetY;
      member.pauseMs = random() * MAX_PAUSE_MS;
      const next = randomSpot({ layout, bounds, centre, random });
      member.targetX = next.x;
      member.targetY = next.y;
      continue;
    }

    member.x += (dx / distance) * stride;
    member.y += (dy / distance) * stride;
  }
}
