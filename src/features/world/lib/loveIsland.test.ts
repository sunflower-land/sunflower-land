import { describe, expect, it } from "vite-plus/test";
import { INITIAL_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { CONFIG } from "lib/config";
import {
  LOVE_ISLAND_MAP_HEIGHT,
  LOVE_ISLAND_MAP_WIDTH,
} from "./loveIslandTiles";
import {
  LOVE_DILEMMA_CHOICES_GRACE_MS,
  LOVE_DILEMMA_CHOOSE_MS,
  LOVE_DILEMMA_MAX_ATTEMPTS,
  LOVE_DILEMMA_MIN_PLAYERS,
  LOVE_DILEMMA_ROUND_MS,
  getLoveDilemmaAttemptsLeft,
  getLoveIslandDailyGame,
  getLoveIslandCentrePuzzle,
  LOVE_ISLAND_CENTRE_PUZZLE_ROTATION,
  getLoveDilemmaBotChoices,
  getLoveDilemmaPayout,
  getLoveDilemmaPlatformPrizes,
  getLoveDilemmaPrize,
  getLoveDilemmaRound,
  getLoveDilemmaTiers,
  isLoveDilemmaRevealReady,
  isLoveDilemmaWinner,
  resolveLoveDilemma,
  LOVE_BOULDER_HITS,
  LOVE_BOULDER_LOCAL_BOT_HITS_PER_SEC,
  LOVE_BOULDER_PRIZE,
  LOVE_BOULDER_RESPAWN_MS,
  LOVE_BOULDER_COINS_PRIZE,
  canClaimLoveBoulder,
  createLoveBoulderLocalRound,
  fromLoveBoulderRoomPrize,
  getLoveBoulderPrizeKey,
  hasClaimedLoveBoulderRound,
  hasClaimedLoveBoulderToday,
  isLoveBoulderRewardOpen,
  tickLoveBoulderLocalRound,
  LOVE_PUSH_BOULDERS,
  LOVE_PUSH_DELTAS,
  LOVE_PUSH_LOCAL_BOT_JOIN_MS,
  LOVE_PUSH_LOCAL_BOT_MOVE_MS,
  LOVE_PUSH_CENTRE,
  LOVE_PUSH_MIN_START_DISTANCE,
  LOVE_PUSH_TARGETS,
  LOVE_PUSH_PRIZE,
  LOVE_PUSH_PUSHERS_NEEDED,
  LOVE_PUSH_SOLVED_MS,
  canClaimLovePush,
  createLovePushLocalRound,
  createLovePushVotes,
  fromLovePushTileIndex,
  getLovePushDistanceToSquare,
  getLovePushLayout,
  getLovePushMaxCount,
  getLovePushPushCounts,
  getLovePushPushersNeeded,
  getLovePushRestart,
  getLovePushSide,
  getLovePushRouteStep,
  getLovePushStep,
  getLovePushSunkCount,
  getLovePushTileAt,
  getLovePushTileCentre,
  isLoveIslandTileWalkable,
  isLovePushTarget,
  pushLoveBoulder,
  pushLovePushLocalRound,
  tickLovePushLocalRound,
  toLovePushTileIndex,
  type LovePushDirection,
  type LovePushFullRound,
  type LovePushTile,
  LOVE_BUTTONS_COUNT,
  LOVE_BUTTONS_HALF_SIZE,
  LOVE_BUTTONS_HOLD_MS,
  LOVE_BUTTONS_LOCAL_BOT_STEP_MS,
  LOVE_BUTTONS_MIN_SPACING,
  LOVE_BUTTONS_NONE,
  LOVE_BUTTONS_PRIZE,
  LOVE_BUTTONS_ROOM_SLACK,
  LOVE_BUTTONS_SOLVED_MS,
  canClaimLoveButtons,
  createLoveButtonsHolds,
  createLoveButtonsLocalRound,
  getLoveButtonAt,
  getLoveButtonsLayout,
  getLoveButtonsPressed,
  getLoveButtonsPressedCount,
  getLoveButtonsStandingCount,
  getLoveButtonsStoodOn,
  getLoveIslandWalkableRegion,
  hasClaimedLoveButtonsToday,
  isLoveButtonHeld,
  isLoveButtonsLocalBot,
  leaveLoveButtons,
  standOnLoveButton,
  tickLoveButtonsLocalRound,
  type LoveButtonsRound,
} from "./loveIsland";

const ONE_DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-09-03T12:00:00Z").getTime();

const vipFarm: GameState = {
  ...INITIAL_FARM,
  vip: { bundles: [], expiresAt: now + 30 * ONE_DAY },
};

describe("getLoveDilemmaRound", () => {
  it("is in the choose phase for the first 30s of a round", () => {
    const startAt =
      Math.floor(now / LOVE_DILEMMA_ROUND_MS) * LOVE_DILEMMA_ROUND_MS;

    const round = getLoveDilemmaRound(startAt + 5000);

    expect(round.phase).toBe("choose");
    expect(round.startAt).toBe(startAt);
    expect(round.chooseEndsAt).toBe(startAt + LOVE_DILEMMA_CHOOSE_MS);
    expect(round.revealEndsAt).toBe(startAt + LOVE_DILEMMA_ROUND_MS);
  });

  it("switches to reveal after 30s and rolls to a new round after 40s", () => {
    const startAt =
      Math.floor(now / LOVE_DILEMMA_ROUND_MS) * LOVE_DILEMMA_ROUND_MS;

    const reveal = getLoveDilemmaRound(startAt + LOVE_DILEMMA_CHOOSE_MS);
    expect(reveal.phase).toBe("reveal");
    expect(reveal.roundId).toBe(getLoveDilemmaRound(startAt).roundId);

    const next = getLoveDilemmaRound(startAt + LOVE_DILEMMA_ROUND_MS);
    expect(next.phase).toBe("choose");
    expect(next.roundId).toBe(reveal.roundId + 1);
  });

  it("assigns every tier to exactly one platform, deterministically", () => {
    const tiers = getLoveDilemmaTiers(12345);

    expect([...tiers].sort()).toEqual([0, 1, 2]);
    expect(getLoveDilemmaTiers(12345)).toEqual(tiers);
    expect(getLoveDilemmaTiers(12346)).not.toEqual(tiers);
  });
});

describe("prizes", () => {
  it("maps tiers to VIP and standard prizes", () => {
    expect(getLoveDilemmaPrize({ tier: 0, isVip: true })).toBe(20);
    expect(getLoveDilemmaPrize({ tier: 2, isVip: true })).toBe(5);
    expect(getLoveDilemmaPrize({ tier: 0, isVip: false })).toBe(3);
    expect(getLoveDilemmaPrize({ tier: 2, isVip: false })).toBe(1);
  });

  it("lists the prize on each platform in platform order", () => {
    expect(
      getLoveDilemmaPlatformPrizes({ tiers: [2, 0, 1], isVip: true }),
    ).toEqual([5, 20, 10]);
  });
});

describe("getLoveDilemmaPayout", () => {
  const withClaims = (amounts: number[]): GameState => ({
    ...INITIAL_FARM,
    floatingIsland: {
      ...INITIAL_FARM.floatingIsland,
      prizeClaims: amounts.map((amount, i) => ({
        claimedAt: now - 1000 * (amounts.length - i),
        amount,
        game: "love_dilemma" as const,
        roundId: i,
      })),
    },
  });

  it("caps a standard player's 3 + 3 at the 5/day limit", () => {
    expect(getLoveDilemmaPayout({ state: withClaims([]), prize: 3, now })).toBe(
      3,
    );
    expect(
      getLoveDilemmaPayout({ state: withClaims([3]), prize: 3, now }),
    ).toBe(2);
  });

  it("pays 3 + 2 + 0 for a standard player's 3, 2, 1 sequence", () => {
    expect(
      getLoveDilemmaPayout({ state: withClaims([3]), prize: 2, now }),
    ).toBe(2);
    expect(
      getLoveDilemmaPayout({ state: withClaims([3, 2]), prize: 1, now }),
    ).toBe(0);
  });

  it("does not cap a VIP under the 100/day limit", () => {
    expect(getLoveDilemmaPayout({ state: vipFarm, prize: 20, now })).toBe(20);
  });
});

describe("isLoveDilemmaRevealReady", () => {
  const chooseEndsAt = now;

  it("is never ready during the choose phase", () => {
    expect(
      isLoveDilemmaRevealReady({
        now: chooseEndsAt - 1,
        chooseEndsAt,
        choicesCount: 5,
        chosenCount: 5,
      }),
    ).toBe(false);
  });

  it("waits while the room's choices have not landed yet", () => {
    expect(
      isLoveDilemmaRevealReady({
        now: chooseEndsAt + 500,
        chooseEndsAt,
        choicesCount: 0,
        chosenCount: 6,
      }),
    ).toBe(false);
    expect(
      isLoveDilemmaRevealReady({
        now: chooseEndsAt + 500,
        chooseEndsAt,
        choicesCount: 3,
        chosenCount: 6,
      }),
    ).toBe(false);
  });

  it("is ready once every locked-in pick has arrived", () => {
    expect(
      isLoveDilemmaRevealReady({
        now: chooseEndsAt + 1000,
        chooseEndsAt,
        choicesCount: 6,
        chosenCount: 6,
      }),
    ).toBe(true);
  });

  it("does not trust an empty map just because chosenCount is 0", () => {
    expect(
      isLoveDilemmaRevealReady({
        now: chooseEndsAt + 500,
        chooseEndsAt,
        choicesCount: 0,
        chosenCount: 0,
      }),
    ).toBe(false);
  });

  it("resolves with whatever is there once the grace period passes", () => {
    expect(
      isLoveDilemmaRevealReady({
        now: chooseEndsAt + LOVE_DILEMMA_CHOICES_GRACE_MS,
        chooseEndsAt,
        choicesCount: 0,
        chosenCount: 0,
      }),
    ).toBe(true);
    expect(
      isLoveDilemmaRevealReady({
        now: chooseEndsAt + LOVE_DILEMMA_CHOICES_GRACE_MS,
        chooseEndsAt,
        choicesCount: 3,
        chosenCount: 6,
      }),
    ).toBe(true);
  });
});

describe("resolveLoveDilemma", () => {
  it("makes the most crowded platform lose", () => {
    const result = resolveLoveDilemma({
      a: 0,
      b: 0,
      c: 0,
      d: 1,
      e: 2,
    });

    expect(result.counts).toEqual([3, 1, 1]);
    expect(result.total).toBe(5);
    expect(result.losingPlatforms).toEqual([0]);
    expect(result.isVoid).toBe(false);
    expect(isLoveDilemmaWinner({ platform: 0, result })).toBe(false);
    expect(isLoveDilemmaWinner({ platform: 1, result })).toBe(true);
    expect(isLoveDilemmaWinner({ platform: 2, result })).toBe(true);
  });

  it("makes everyone on tied top platforms lose", () => {
    const result = resolveLoveDilemma({
      a: 0,
      b: 0,
      c: 1,
      d: 1,
      e: 2,
    });

    expect(result.losingPlatforms).toEqual([0, 1]);
    expect(isLoveDilemmaWinner({ platform: 0, result })).toBe(false);
    expect(isLoveDilemmaWinner({ platform: 1, result })).toBe(false);
    expect(isLoveDilemmaWinner({ platform: 2, result })).toBe(true);
  });

  it("voids the round with fewer than the minimum players", () => {
    const result = resolveLoveDilemma({ a: 0, b: 1, c: 2, d: 2 });

    expect(result.total).toBe(LOVE_DILEMMA_MIN_PLAYERS - 1);
    expect(result.isVoid).toBe(true);
    expect(isLoveDilemmaWinner({ platform: 1, result })).toBe(false);
  });

  it("ignores out-of-range platforms", () => {
    const result = resolveLoveDilemma({ a: -1, b: 3, c: 2 });

    expect(result.counts).toEqual([0, 0, 1]);
    expect(result.total).toBe(1);
  });
});

describe("attempts", () => {
  it("counts every claim for the game today, wins and losses alike", () => {
    const state: GameState = {
      ...INITIAL_FARM,
      floatingIsland: {
        ...INITIAL_FARM.floatingIsland,
        prizeClaims: [
          { claimedAt: now - 3000, amount: 0, game: "love_dilemma" },
          { claimedAt: now - 2000, amount: 20, game: "love_dilemma" },
          { claimedAt: now - 1000, amount: 5, game: "petal_puzzle" },
          { claimedAt: now - ONE_DAY, amount: 0, game: "love_dilemma" },
        ],
      },
    };

    expect(getLoveDilemmaAttemptsLeft({ state, now })).toBe(
      LOVE_DILEMMA_MAX_ATTEMPTS - 2,
    );
  });

  it("never goes below zero", () => {
    const state: GameState = {
      ...INITIAL_FARM,
      floatingIsland: {
        ...INITIAL_FARM.floatingIsland,
        prizeClaims: Array.from({ length: 5 }, () => ({
          claimedAt: now,
          amount: 0,
          game: "love_dilemma" as const,
        })),
      },
    };

    expect(getLoveDilemmaAttemptsLeft({ state, now })).toBe(0);
  });
});

describe("getLoveDilemmaBotChoices", () => {
  it("is deterministic per round and picks valid platforms", () => {
    const first = getLoveDilemmaBotChoices(42, 6);
    const again = getLoveDilemmaBotChoices(42, 6);

    expect(again).toEqual(first);
    expect(Object.keys(first)).toHaveLength(6);
    Object.values(first).forEach((platform) => {
      expect(platform).toBeGreaterThanOrEqual(0);
      expect(platform).toBeLessThan(3);
    });
  });

  it("varies between rounds", () => {
    const rounds = Array.from({ length: 20 }, (_, i) =>
      JSON.stringify(getLoveDilemmaBotChoices(i, 6)),
    );

    expect(new Set(rounds).size).toBeGreaterThan(1);
  });
});

describe("Love Boulder", () => {
  const withBoulderClaims = (
    claims: { claimedAt: number; roundId: number }[],
  ): GameState => ({
    ...vipFarm,
    floatingIsland: {
      ...vipFarm.floatingIsland,
      prizeClaims: claims.map((claim) => ({
        ...claim,
        // The prize is a box or coins, recorded as worth 0 Love Charms
        amount: 0,
        game: "love_boulder" as const,
      })),
    },
  });

  describe("local round", () => {
    it("starts with a full boulder", () => {
      const round = createLoveBoulderLocalRound(now);

      expect(round.hitsRemaining).toBe(LOVE_BOULDER_HITS);
      expect(round.broken).toBe(false);
      expect(round.respawnAt).toBeUndefined();
    });

    it("lets the crowd chip away over time, carrying fractions", () => {
      const start = createLoveBoulderLocalRound(now);
      const later = tickLoveBoulderLocalRound({
        round: start,
        now: now + 10_000,
      });

      expect(later.hitsRemaining).toBe(
        LOVE_BOULDER_HITS - 10 * LOVE_BOULDER_LOCAL_BOT_HITS_PER_SEC,
      );
      expect(later.broken).toBe(false);

      // Half a hit's worth of time - nothing yet, but it isn't lost
      const halfHitMs = 500 / LOVE_BOULDER_LOCAL_BOT_HITS_PER_SEC;
      const half = tickLoveBoulderLocalRound({
        round: later,
        now: now + 10_000 + halfHitMs,
      });
      expect(half.hitsRemaining).toBe(later.hitsRemaining);
      const whole = tickLoveBoulderLocalRound({
        round: half,
        now: now + 10_000 + 2 * halfHitMs,
      });
      expect(whole.hitsRemaining).toBe(later.hitsRemaining - 1);
    });

    it("breaks at zero, opens the prize window, then respawns", () => {
      const nearlyDone = {
        ...createLoveBoulderLocalRound(now),
        hitsRemaining: 1,
      };

      const broken = tickLoveBoulderLocalRound({
        round: nearlyDone,
        now: now + 1000,
      });
      expect(broken.broken).toBe(true);
      expect(broken.hitsRemaining).toBe(0);
      expect(broken.brokenAt).toBe(now + 1000);
      expect(broken.respawnAt).toBe(now + 1000 + LOVE_BOULDER_RESPAWN_MS);
      expect(isLoveBoulderRewardOpen({ round: broken, now: now + 1000 })).toBe(
        true,
      );
      expect(
        isLoveBoulderRewardOpen({
          round: broken,
          now: now + 1000 + LOVE_BOULDER_RESPAWN_MS,
        }),
      ).toBe(false);

      const stillBroken = tickLoveBoulderLocalRound({
        round: broken,
        now: now + 3000,
      });
      expect(stillBroken).toBe(broken);

      const next = tickLoveBoulderLocalRound({
        round: broken,
        now: now + 1000 + LOVE_BOULDER_RESPAWN_MS,
      });
      expect(next.roundId).toBe(broken.roundId + 1);
      expect(next.broken).toBe(false);
      expect(next.hitsRemaining).toBe(LOVE_BOULDER_HITS);
    });

    it("breaks on the player's own hit", () => {
      const round = { ...createLoveBoulderLocalRound(now), hitsRemaining: 0 };

      expect(tickLoveBoulderLocalRound({ round, now }).broken).toBe(true);
    });

    it("never opens the prize while the boulder stands", () => {
      const round = createLoveBoulderLocalRound(now);

      expect(isLoveBoulderRewardOpen({ round, now })).toBe(false);
    });
  });

  describe("claims", () => {
    it("pays everyone who helped, once", () => {
      expect(
        canClaimLoveBoulder({ state: vipFarm, myHits: 1, roundId: 3, now }),
      ).toBe(true);
      expect(
        canClaimLoveBoulder({ state: vipFarm, myHits: 0, roundId: 3, now }),
      ).toBe(false);
    });

    it("only allows one claim a day", () => {
      const claimed = withBoulderClaims([
        { claimedAt: now - 1000, roundId: 2 },
      ]);

      expect(hasClaimedLoveBoulderToday({ state: claimed, now })).toBe(true);
      expect(
        canClaimLoveBoulder({ state: claimed, myHits: 5, roundId: 3, now }),
      ).toBe(false);
    });

    it("resets on the next UTC day", () => {
      const yesterday = withBoulderClaims([
        { claimedAt: now - ONE_DAY, roundId: 2 },
      ]);

      expect(hasClaimedLoveBoulderToday({ state: yesterday, now })).toBe(false);
      expect(
        canClaimLoveBoulder({ state: yesterday, myHits: 5, roundId: 3, now }),
      ).toBe(true);
    });

    it("never claims the same boulder twice", () => {
      const claimed = withBoulderClaims([
        { claimedAt: now - 1000, roundId: 3 },
      ]);

      expect(
        hasClaimedLoveBoulderRound({ state: claimed, roundId: 3, now }),
      ).toBe(true);
      expect(
        hasClaimedLoveBoulderRound({ state: claimed, roundId: 4, now }),
      ).toBe(false);
    });

    it("is not gated by the Love Charm cap - a capped player can still claim", () => {
      const capped: GameState = {
        ...INITIAL_FARM,
        floatingIsland: {
          ...INITIAL_FARM.floatingIsland,
          prizeClaims: [
            { claimedAt: now - 1000, amount: 5, game: "love_dilemma" },
          ],
        },
      };

      expect(
        canClaimLoveBoulder({ state: capped, myHits: 1, roundId: 3, now }),
      ).toBe(true);
    });
  });

  describe("room prize", () => {
    it("reads a box from the room's item name and amount", () => {
      expect(
        fromLoveBoulderRoomPrize({ prize: "Bronze Food Box", amount: 1 }),
      ).toEqual({ type: "item", item: "Bronze Food Box", amount: 1 });
    });

    it("reads coins from the room's Coins name", () => {
      expect(
        fromLoveBoulderRoomPrize({
          prize: LOVE_BOULDER_COINS_PRIZE,
          amount: 250,
        }),
      ).toEqual({ type: "coins", amount: 250 });
      expect(
        fromLoveBoulderRoomPrize({
          prize: LOVE_BOULDER_COINS_PRIZE,
          amount: 500,
        }),
      ).toEqual({ type: "coins", amount: 500 });
    });

    it("falls back to the stand-in prize for a room that predates the roll", () => {
      expect(fromLoveBoulderRoomPrize({ prize: "", amount: 0 })).toEqual(
        LOVE_BOULDER_PRIZE,
      );
      expect(fromLoveBoulderRoomPrize({})).toEqual(LOVE_BOULDER_PRIZE);
    });

    it("keys each prize distinctly so the label is only rebuilt on change", () => {
      const keys = [
        { type: "item" as const, item: "Bronze Love Box" as const, amount: 1 },
        { type: "item" as const, item: "Bronze Food Box" as const, amount: 1 },
        { type: "coins" as const, amount: 250 },
        { type: "coins" as const, amount: 500 },
      ].map(getLoveBoulderPrizeKey);

      expect(new Set(keys).size).toBe(4);
      expect(getLoveBoulderPrizeKey({ type: "coins", amount: 250 })).toBe(
        keys[2],
      );
    });

    it("carries the prize through the local stand-in", () => {
      const round = createLoveBoulderLocalRound(now);
      expect(round.prize).toEqual(LOVE_BOULDER_PRIZE);

      const broken = tickLoveBoulderLocalRound({
        round: {
          ...round,
          hitsRemaining: 1,
          prize: { type: "coins", amount: 500 },
        },
        now: now + 10_000,
      });
      expect(broken.broken).toBe(true);
      expect(broken.prize).toEqual({ type: "coins", amount: 500 });
    });
  });
});

describe("Lover's Push", () => {
  const tile = (x: number, y: number): LovePushTile => ({ x, y });
  /** Tiles in the clearing around the pit - all open ground. */
  const clearing = [tile(34, 34), tile(40, 33), tile(36, 36), tile(42, 35)];

  const round = (
    overrides: Partial<LovePushFullRound> = {},
  ): LovePushFullRound => {
    const boulders = overrides.boulders ?? clearing;
    const votes = overrides.votes ?? createLovePushVotes();

    return {
      roundId: 1,
      boulders,
      starts: overrides.starts ?? boulders,
      sunk: boulders.map(() => false),
      resets: boulders.map(() => 0),
      votes,
      pushes: votes.map(getLovePushPushCounts),
      pushers: {},
      solved: false,
      ...overrides,
    };
  };

  /** `count` players push a boulder the same way, one after another. */
  const crowdPush = (
    start: LovePushFullRound,
    {
      boulder,
      direction,
      count = LOVE_PUSH_PUSHERS_NEEDED,
      prefix = "f",
    }: {
      boulder: number;
      direction: LovePushDirection;
      count?: number;
      prefix?: string;
    },
  ): LovePushFullRound =>
    Array.from({ length: count }, (_, i) => `${prefix}${i + 1}`).reduce(
      (current, farmId) =>
        pushLoveBoulder({ round: current, boulder, direction, farmId, now }),
      start,
    );

  describe("tiles", () => {
    it("round-trips through the row-major index across the island map", () => {
      expect(toLovePushTileIndex(tile(0, 0))).toBe(0);
      expect(toLovePushTileIndex(tile(0, 1))).toBe(LOVE_ISLAND_MAP_WIDTH);
      expect(fromLovePushTileIndex(toLovePushTileIndex(tile(38, 35)))).toEqual(
        tile(38, 35),
      );
    });

    it("puts the four squares in the middle of the clearing", () => {
      expect(getLovePushTileCentre(LOVE_PUSH_CENTRE)).toEqual({
        x: 616,
        y: 568,
      });
      expect(getLovePushTileAt({ x: 615, y: 566 })).toEqual(LOVE_PUSH_CENTRE);
      expect(LOVE_PUSH_TARGETS).toHaveLength(LOVE_PUSH_BOULDERS);
      LOVE_PUSH_TARGETS.forEach((square) => {
        expect(isLovePushTarget(square)).toBe(true);
        expect(isLoveIslandTileWalkable(square)).toBe(true);
        expect(
          Math.abs(square.x - LOVE_PUSH_CENTRE.x) +
            Math.abs(square.y - LOVE_PUSH_CENTRE.y),
        ).toBeLessThanOrEqual(2);
      });
      expect(isLovePushTarget(tile(36, 35))).toBe(false);
    });

    it("knows the island's ground from its water and rocks", () => {
      expect(isLoveIslandTileWalkable(LOVE_PUSH_CENTRE)).toBe(true);
      clearing.forEach((spot) =>
        expect(isLoveIslandTileWalkable(spot)).toBe(true),
      );
      // Water off the island's edge, the Love Boulder's rock, and off the map
      expect(isLoveIslandTileWalkable(tile(3, 9))).toBe(false);
      expect(isLoveIslandTileWalkable(tile(38, 22))).toBe(false);
      expect(isLoveIslandTileWalkable(tile(-1, 35))).toBe(false);
      expect(isLoveIslandTileWalkable(tile(80, 35))).toBe(false);
    });
  });

  describe("getLovePushStep", () => {
    it("rolls onto open ground", () => {
      expect(
        getLovePushStep({ boulders: clearing, boulder: 0, direction: "east" }),
      ).toEqual({ step: "move", to: tile(35, 34) });
    });

    it("parks on a free square", () => {
      // (36, 35) is just west of the bottom-left square (37, 35)
      const beside = [tile(36, 35), ...clearing.slice(1)];

      expect(
        getLovePushStep({ boulders: beside, boulder: 0, direction: "east" }),
      ).toEqual({ step: "sink", to: tile(37, 35) });
    });

    it("resets when it hits the water, a rock, or the edge of the map", () => {
      // (10, 35) is the last ground before the water to the west; (13, 35)
      // has rock to its east
      const edge = [tile(10, 35), tile(13, 35), tile(0, 35), tile(42, 35)];

      expect(
        getLovePushStep({ boulders: edge, boulder: 0, direction: "west" }).step,
      ).toBe("reset");
      expect(
        getLovePushStep({ boulders: edge, boulder: 1, direction: "east" }).step,
      ).toBe("reset");
      expect(
        getLovePushStep({ boulders: edge, boulder: 2, direction: "west" }).step,
      ).toBe("reset");
    });

    it("resets when it hits any other boulder - out in the open or parked in a square", () => {
      const pair = [tile(34, 34), tile(35, 34), tile(36, 36), tile(42, 35)];
      expect(
        getLovePushStep({ boulders: pair, boulder: 0, direction: "east" }).step,
      ).toBe("reset");

      // The square (37, 35) is taken by boulder 1 - rolling in is a crash
      const taken = [tile(36, 35), tile(37, 35), tile(36, 36), tile(42, 35)];
      expect(
        getLovePushStep({ boulders: taken, boulder: 0, direction: "east" })
          .step,
      ).toBe("reset");
    });
  });

  describe("paths to the squares", () => {
    it("measures pushes to a square, ignoring the other boulders", () => {
      LOVE_PUSH_TARGETS.forEach((square) =>
        expect(getLovePushDistanceToSquare(square)).toBe(0),
      );
      expect(getLovePushDistanceToSquare(tile(36, 35))).toBe(1);
      clearing.forEach((spot) => {
        expect(getLovePushDistanceToSquare(spot)).toBeGreaterThan(0);
      });
    });

    it("has no path from the water or from behind a rock", () => {
      expect(getLovePushDistanceToSquare(tile(3, 9))).toBeUndefined();
      expect(getLovePushDistanceToSquare(tile(38, 22))).toBeUndefined();
    });

    it("routes a boulder to a free square around the others", () => {
      // Alone, (36, 35) rolls straight east into (37, 35)
      const alone = [tile(36, 35), tile(20, 35), tile(38, 47), tile(55, 35)];
      expect(getLovePushRouteStep({ boulders: alone, boulder: 0 })).toBe(
        "east",
      );

      // With (37, 35) taken it has to go round to another square
      const taken = [tile(36, 35), tile(37, 35), tile(38, 47), tile(55, 35)];
      const step = getLovePushRouteStep({ boulders: taken, boulder: 0 });
      expect(step).toBeDefined();
      expect(step).not.toBe("east");
      expect(
        getLovePushStep({ boulders: taken, boulder: 0, direction: step! }).step,
      ).toBe("move");

      // Every start has a route
      const { starts } = getLovePushLayout(4);
      starts.forEach((_, boulder) => {
        expect(
          getLovePushRouteStep({ boulders: starts, boulder }),
        ).toBeDefined();
      });
    });

    it("has no route when every square is taken or the way is blocked", () => {
      const full = [tile(24, 35), ...LOVE_PUSH_TARGETS.slice(0, 3)];
      // Three squares taken, one free - still a route
      expect(
        getLovePushRouteStep({ boulders: full, boulder: 0 }),
      ).toBeDefined();

      expect(
        getLovePushRouteStep({
          boulders: [tile(3, 9), ...clearing.slice(1)],
          boulder: 0,
        }),
      ).toBeUndefined();
    });
  });

  describe("getLovePushLayout", () => {
    /** The sides that have somewhere a boulder could start. */
    const sidesWithRoom = () => {
      const sides = new Set<number>();
      for (let y = 0; y < LOVE_ISLAND_MAP_HEIGHT; y++) {
        for (let x = 0; x < LOVE_ISLAND_MAP_WIDTH; x++) {
          const spot = tile(x, y);
          const far =
            Math.abs(x - LOVE_PUSH_CENTRE.x) +
              Math.abs(y - LOVE_PUSH_CENTRE.y) >=
            LOVE_PUSH_MIN_START_DISTANCE;
          if (far && getLovePushDistanceToSquare(spot) !== undefined) {
            sides.add(getLovePushSide(spot));
          }
        }
      }
      return sides;
    };

    it("tells the sides of the island apart around the pit", () => {
      expect(getLovePushSide(tile(38, 20))).toBe(0);
      expect(getLovePushSide(tile(55, 35))).toBe(1);
      expect(getLovePushSide(tile(38, 48))).toBe(2);
      expect(getLovePushSide(tile(20, 36))).toBe(3);
    });

    it("is deterministic per round and differs between rounds", () => {
      expect(getLovePushLayout(7)).toEqual(getLovePushLayout(7));
      expect(getLovePushLayout(7)).not.toEqual(getLovePushLayout(8));
    });

    it("starts every boulder far from the pit, on ground, with a way to roll it home", () => {
      for (let roundId = 1; roundId <= 25; roundId++) {
        const { starts } = getLovePushLayout(roundId);

        expect(starts).toHaveLength(LOVE_PUSH_BOULDERS);
        expect(new Set(starts.map(toLovePushTileIndex)).size).toBe(
          LOVE_PUSH_BOULDERS,
        );
        starts.forEach((start) => {
          expect(isLoveIslandTileWalkable(start)).toBe(true);
          expect(
            Math.abs(start.x - LOVE_PUSH_CENTRE.x) +
              Math.abs(start.y - LOVE_PUSH_CENTRE.y),
          ).toBeGreaterThanOrEqual(LOVE_PUSH_MIN_START_DISTANCE);
          expect(getLovePushDistanceToSquare(start)).toBeGreaterThan(0);
        });
      }
    });

    it("deals one boulder to the top, right, bottom and left of the island", () => {
      const sides = sidesWithRoom();
      expect(sides.size).toBe(4);

      for (let roundId = 1; roundId <= 10; roundId++) {
        const { starts } = getLovePushLayout(roundId);
        expect(starts.map(getLovePushSide)).toEqual([0, 1, 2, 3]);
      }
    });

    it("restarts a crashed boulder somewhere new on its own side", () => {
      const { starts } = getLovePushLayout(3);

      for (let resets = 1; resets <= 5; resets++) {
        const restart = getLovePushRestart({
          roundId: 3,
          boulder: 3,
          resets,
          boulders: starts,
          starts,
        });

        expect(restart).not.toEqual(starts[3]);
        expect(getLovePushSide(restart)).toBe(3);
        expect(getLovePushDistanceToSquare(restart)).toBeGreaterThan(0);
        expect(starts.some((s) => s.x === restart.x && s.y === restart.y)).toBe(
          false,
        );
      }

      // Seeded: the same crash always lands in the same place
      const again = getLovePushRestart({
        roundId: 3,
        boulder: 3,
        resets: 2,
        boulders: starts,
        starts,
      });
      expect(again).toEqual(
        getLovePushRestart({
          roundId: 3,
          boulder: 3,
          resets: 2,
          boulders: starts,
          starts,
        }),
      );
      expect(again).not.toEqual(
        getLovePushRestart({
          roundId: 3,
          boulder: 3,
          resets: 1,
          boulders: starts,
          starts,
        }),
      );
    });
  });

  describe("push counts", () => {
    it("is empty while nobody is pushing", () => {
      expect(getLovePushPushCounts({})).toEqual({});
      expect(getLovePushMaxCount({})).toBe(0);
    });

    it("counts every direction separately - the crowd may be split", () => {
      const pushes = getLovePushPushCounts({
        f1: "east",
        f2: "north",
        f3: "east",
        f4: "east",
        f5: "north",
      });

      expect(pushes).toEqual({ east: 3, north: 2 });
      expect(getLovePushMaxCount(pushes)).toBe(3);
    });
  });

  describe("pushLoveBoulder", () => {
    it("takes five players to move a boulder on mainnet, two everywhere else", () => {
      expect(getLovePushPushersNeeded("mainnet")).toBe(5);
      expect(getLovePushPushersNeeded("amoy")).toBe(2);
      expect(LOVE_PUSH_PUSHERS_NEEDED).toBe(
        getLovePushPushersNeeded(CONFIG.NETWORK),
      );
    });

    it("counts a push without moving the boulder", () => {
      const next = pushLoveBoulder({
        round: round(),
        boulder: 0,
        direction: "east",
        farmId: "f1",
        now,
      });

      expect(next.boulders).toEqual(clearing);
      expect(next.votes[0]).toEqual({ f1: "east" });
      expect(next.pushes[0]).toEqual({ east: 1 });
      expect(next.pushes.slice(1)).toEqual([{}, {}, {}]);
      expect(next.pushers).toEqual({});
      expect(next.solved).toBe(false);
    });

    it("counts up as more players push the same way", () => {
      const short = crowdPush(round(), {
        boulder: 0,
        direction: "east",
        count: LOVE_PUSH_PUSHERS_NEEDED - 1,
      });

      expect(short.boulders).toEqual(clearing);
      expect(short.pushes[0]).toEqual({ east: LOVE_PUSH_PUSHERS_NEEDED - 1 });
    });

    it("rolls the boulder once the last player pushes, crediting all of them", () => {
      const moved = crowdPush(round(), { boulder: 0, direction: "east" });

      expect(moved.boulders[0]).toEqual(tile(35, 34));
      expect(moved.boulders.slice(1)).toEqual(clearing.slice(1));
      expect(moved.pushers).toEqual(
        Object.fromEntries(
          Array.from({ length: LOVE_PUSH_PUSHERS_NEEDED }, (_, i) => [
            `f${i + 1}`,
            1,
          ]),
        ),
      );
      // Every push on it is spent
      expect(moved.votes[0]).toEqual({});
      expect(moved.pushes[0]).toEqual({});
      expect(moved.resets[0]).toBe(0);
      expect(moved.solved).toBe(false);
    });

    it("only counts each player once, and lets them change sides", () => {
      let next = round();
      for (let i = 0; i < 10; i++) {
        next = pushLoveBoulder({
          round: next,
          boulder: 0,
          direction: "east",
          farmId: "f1",
          now,
        });
      }

      expect(next.boulders).toEqual(clearing);
      expect(next.pushes[0]).toEqual({ east: 1 });

      // Pushing the same way again changes nothing at all
      expect(
        pushLoveBoulder({
          round: next,
          boulder: 0,
          direction: "east",
          farmId: "f1",
          now,
        }),
      ).toBe(next);

      const switched = pushLoveBoulder({
        round: next,
        boulder: 0,
        direction: "south",
        farmId: "f1",
        now,
      });

      expect(switched.votes[0]).toEqual({ f1: "south" });
      expect(switched.pushes[0]).toEqual({ south: 1 });
    });

    it("needs the crowd pushing the SAME way - a split crowd goes nowhere", () => {
      const short = LOVE_PUSH_PUSHERS_NEEDED - 1;
      const split = crowdPush(
        crowdPush(round(), { boulder: 0, direction: "east", count: short }),
        { boulder: 0, direction: "south", count: short, prefix: "s" },
      );

      expect(split.boulders).toEqual(clearing);
      // Both sides show
      expect(split.pushes[0]).toEqual({ east: short, south: short });

      // One more to the south and it goes south - and the easterners'
      // pushes are spent with it
      const moved = crowdPush(split, {
        boulder: 0,
        direction: "south",
        count: 1,
        prefix: "t",
      });

      expect(moved.boulders[0]).toEqual(tile(34, 35));
      expect(Object.keys(moved.pushers).sort()).toEqual(
        [...Array.from({ length: short }, (_, i) => `s${i + 1}`), "t1"].sort(),
      );
      expect(moved.votes[0]).toEqual({});
    });

    it("keeps pushes on the other boulders when one rolls", () => {
      const pushing = pushLoveBoulder({
        round: round(),
        boulder: 1,
        direction: "west",
        farmId: "f1",
        now,
      });
      const moved = crowdPush(pushing, { boulder: 0, direction: "east" });

      expect(moved.votes[1]).toEqual({ f1: "west" });
      expect(moved.pushes[1]).toEqual({ west: 1 });
    });

    it("restarts a boulder somewhere new on its side when it hits something, crediting nobody", () => {
      // Boulder 3 is the left one; (10, 35) is the last ground before the
      // water to the west
      const boulders = [tile(38, 25), tile(50, 35), tile(38, 45), tile(11, 35)];
      const starts = [tile(38, 25), tile(50, 35), tile(38, 45), tile(10, 35)];
      const edge = round({ boulders, starts });

      const reset = crowdPush(edge, { boulder: 3, direction: "west" });
      expect(reset.boulders[3]).toEqual(tile(10, 35));

      const again = crowdPush(reset, { boulder: 3, direction: "west" });
      expect(again.resets[3]).toBe(1);
      // Somewhere new on the left, and that's where it is now
      expect(again.starts[3]).not.toEqual(tile(10, 35));
      expect(getLovePushSide(again.starts[3])).toBe(3);
      expect(again.boulders[3]).toEqual(again.starts[3]);
      expect(again.starts.slice(0, 3)).toEqual(starts.slice(0, 3));
      expect(again.pushers).toEqual(reset.pushers);
      expect(again.votes[3]).toEqual({});
      expect(again.pushes[3]).toEqual({});

      // Into another boulder too
      const pair = round({
        boulders: [tile(34, 34), tile(35, 34), tile(36, 36), tile(42, 35)],
      });
      const bumped = crowdPush(pair, { boulder: 0, direction: "east" });
      expect(bumped.resets[0]).toBe(1);
      expect(bumped.boulders[0]).toEqual(bumped.starts[0]);
      expect(bumped.boulders[0]).not.toEqual(tile(34, 34));
      expect(bumped.pushers).toEqual({});
    });

    it("parks a boulder rolled onto a free square, and solves on the last one", () => {
      // Three squares taken; the last boulder sits just west of the free one
      const beside = round({
        boulders: [tile(36, 35), tile(37, 34), tile(38, 34), tile(38, 35)],
        sunk: [false, true, true, true],
      });

      const parked = crowdPush(beside, { boulder: 0, direction: "east" });

      expect(parked.boulders[0]).toEqual(tile(37, 35));
      expect(parked.sunk).toEqual([true, true, true, true]);
      expect(getLovePushSunkCount(parked.sunk)).toBe(4);
      expect(Object.keys(parked.pushers)).toHaveLength(
        LOVE_PUSH_PUSHERS_NEEDED,
      );
      expect(parked.solved).toBe(true);
      expect(parked.solvedAt).toBe(now);
      expect(parked.nextRoundAt).toBe(now + LOVE_PUSH_SOLVED_MS);

      // Nothing moves once solved
      expect(
        pushLoveBoulder({
          round: parked,
          boulder: 0,
          direction: "west",
          farmId: "f9",
          now,
        }),
      ).toBe(parked);
    });

    it("crashes a boulder rolled into a taken square", () => {
      const taken = round({
        boulders: [tile(36, 35), tile(37, 35), tile(20, 35), tile(55, 35)],
        sunk: [false, true, false, false],
      });

      const crashed = crowdPush(taken, { boulder: 0, direction: "east" });

      expect(crashed.resets[0]).toBe(1);
      expect(crashed.sunk).toEqual([false, true, false, false]);
      expect(crashed.boulders[1]).toEqual(tile(37, 35));
      expect(crashed.pushers).toEqual({});
    });

    it("ignores pushes on a boulder that's already parked", () => {
      const partly = round({
        boulders: [tile(37, 35), ...clearing.slice(1)],
        sunk: [true, false, false, false],
      });

      expect(
        pushLoveBoulder({
          round: partly,
          boulder: 0,
          direction: "west",
          farmId: "f1",
          now,
        }),
      ).toBe(partly);
      expect(partly.solved).toBe(false);
    });
  });

  describe("claims", () => {
    it("pays the petal puzzle's old prize", () => {
      expect(LOVE_PUSH_PRIZE).toEqual({ item: "Bronze Love Box", amount: 1 });
    });

    /**
     * The box is not Love Charms, so a player who has already spent the day's
     * whole Love Charm allowance elsewhere is still paid in full - the thing
     * the VIP/standard split used to decide.
     */
    it("pays the same however many Love Charms have been claimed today", () => {
      const spent: GameState = {
        ...INITIAL_FARM,
        floatingIsland: {
          ...INITIAL_FARM.floatingIsland,
          prizeClaims: [
            { claimedAt: now - 1000, amount: 5, game: "love_dilemma" },
          ],
        },
      };

      expect(
        canClaimLovePush({ state: spent, myMoves: 1, roundId: 1, now }),
      ).toBe(true);
      expect(
        canClaimLovePush({ state: vipFarm, myMoves: 1, roundId: 1, now }),
      ).toBe(true);
    });

    it("only pays players who helped roll a boulder", () => {
      expect(
        canClaimLovePush({ state: INITIAL_FARM, myMoves: 0, roundId: 1, now }),
      ).toBe(false);
      expect(
        canClaimLovePush({ state: INITIAL_FARM, myMoves: 1, roundId: 1, now }),
      ).toBe(true);
    });

    it("pays once a day, and never the same round twice", () => {
      const claimed: GameState = {
        ...INITIAL_FARM,
        floatingIsland: {
          ...INITIAL_FARM.floatingIsland,
          prizeClaims: [
            { claimedAt: now - 1000, amount: 3, game: "love_push", roundId: 1 },
          ],
        },
      };

      expect(
        canClaimLovePush({ state: claimed, myMoves: 2, roundId: 1, now }),
      ).toBe(false);
      expect(
        canClaimLovePush({ state: claimed, myMoves: 2, roundId: 2, now }),
      ).toBe(false);
      expect(
        canClaimLovePush({
          state: claimed,
          myMoves: 2,
          roundId: 2,
          now: now + ONE_DAY,
        }),
      ).toBe(true);
    });
  });

  describe("local mode", () => {
    it("starts with the round's boulders at their starts, nobody pushing", () => {
      const local = createLovePushLocalRound(now, 5);
      const { starts } = getLovePushLayout(5);

      expect(local.boulders).toEqual(starts);
      expect(local.starts).toEqual(starts);
      expect(local.sunk).toEqual([false, false, false, false]);
      expect(local.resets).toEqual([0, 0, 0, 0]);
      expect(local.pushes).toEqual([{}, {}, {}, {}]);
      expect(local.solved).toBe(false);
    });

    it("counts the local player's push straight away, then the crowd joins until it rolls", () => {
      const local = createLovePushLocalRound(now, 5);
      const direction = getLovePushRouteStep({
        boulders: local.boulders,
        boulder: 0,
      }) as LovePushDirection;
      expect(direction).toBeDefined();

      let next = pushLovePushLocalRound({
        round: local,
        boulder: 0,
        direction,
        farmId: "farm-1",
        now,
      });

      expect(next.boulders).toEqual(local.boulders);
      expect(next.pushes[0]).toEqual({ [direction]: 1 });
      expect(next.myPush).toEqual({ boulder: 0, direction, farmId: "farm-1" });

      // Nobody joins straight away
      expect(
        tickLovePushLocalRound({
          round: next,
          now: now + LOVE_PUSH_LOCAL_BOT_JOIN_MS - 1,
        }),
      ).toBe(next);

      // One simulated player a second, until there are enough
      for (let joined = 1; joined < LOVE_PUSH_PUSHERS_NEEDED - 1; joined++) {
        next = tickLovePushLocalRound({
          round: next,
          now: now + joined * LOVE_PUSH_LOCAL_BOT_JOIN_MS,
        });
        expect(next.boulders).toEqual(local.boulders);
        expect(next.pushes[0]).toEqual({ [direction]: joined + 1 });
      }

      next = tickLovePushLocalRound({
        round: next,
        now: now + (LOVE_PUSH_PUSHERS_NEEDED - 1) * LOVE_PUSH_LOCAL_BOT_JOIN_MS,
      });

      const delta = LOVE_PUSH_DELTAS[direction];
      expect(next.boulders[0]).toEqual({
        x: local.boulders[0].x + delta.x,
        y: local.boulders[0].y + delta.y,
      });
      expect(next.pushers["farm-1"]).toBe(1);
      expect(next.pushes[0]).toEqual({});
      expect(next.moves).toBe(1);
      expect(next.myPush).toBeUndefined();
    });

    it("has the crowd roll a boulder toward a square on its own now and then", () => {
      const local = createLovePushLocalRound(now, 5);

      const early = tickLovePushLocalRound({
        round: local,
        now: now + LOVE_PUSH_LOCAL_BOT_MOVE_MS - 1,
      });
      expect(early.boulders).toEqual(local.boulders);

      const later = tickLovePushLocalRound({
        round: local,
        now: now + LOVE_PUSH_LOCAL_BOT_MOVE_MS,
      });
      expect(later.boulders).not.toEqual(local.boulders);
      expect(later.moves).toBe(1);
      expect(later.resets).toEqual([0, 0, 0, 0]);
      expect(later.pushers["farm-1"]).toBeUndefined();
      // The whole crowd pushed it, and their pushes are spent
      expect(later.pushes).toEqual([{}, {}, {}, {}]);

      // Closer to a square than it was
      const moved = later.boulders.findIndex(
        (spot, index) =>
          spot.x !== local.boulders[index].x ||
          spot.y !== local.boulders[index].y,
      );
      expect(getLovePushDistanceToSquare(later.boulders[moved])).toBe(
        (getLovePushDistanceToSquare(local.boulders[moved]) as number) - 1,
      );

      // And waits again before the next one
      expect(
        tickLovePushLocalRound({
          round: later,
          now: now + LOVE_PUSH_LOCAL_BOT_MOVE_MS + 1,
        }).boulders,
      ).toEqual(later.boulders);
    });

    it("starts fresh boulders after the celebration", () => {
      const solved = {
        ...createLovePushLocalRound(now, 5),
        solved: true,
        sunk: [true, true, true, true],
        solvedAt: now,
        nextRoundAt: now + LOVE_PUSH_SOLVED_MS,
      };

      expect(
        tickLovePushLocalRound({
          round: solved,
          now: now + LOVE_PUSH_SOLVED_MS - 1,
        }),
      ).toBe(solved);

      const next = tickLovePushLocalRound({
        round: solved,
        now: now + LOVE_PUSH_SOLVED_MS,
      });
      expect(next.roundId).toBe(6);
      expect(next.solved).toBe(false);
      expect(next.boulders).toEqual(getLovePushLayout(6).starts);
    });
  });
});

describe("getLoveIslandCentrePuzzle", () => {
  it("gives Love Buttons and Lover's Push a UTC day each, strictly alternating", () => {
    expect(LOVE_ISLAND_CENTRE_PUZZLE_ROTATION).toEqual(["push", "buttons"]);

    const days = Array.from({ length: 9 }, (_, i) =>
      getLoveIslandCentrePuzzle(Date.UTC(2026, 8, 15 + i, 12)),
    );

    // 2026-09-15 is Love Buttons' day; a week on it's the other one
    expect(days[0]).toBe("buttons");
    days.forEach((puzzle, i) => {
      expect(puzzle).toBe(i % 2 === 0 ? "buttons" : "push");
    });
  });

  it("switches on the UTC day boundary, not the local one", () => {
    const midnight = Date.UTC(2026, 8, 16);

    expect(getLoveIslandCentrePuzzle(midnight - 1)).toBe("buttons");
    expect(getLoveIslandCentrePuzzle(midnight)).toBe("push");
  });
});

describe("getLoveIslandDailyGame", () => {
  it("alternates the boulder and the Marvel by UTC weekday", () => {
    // 2026-09-14 is a Monday
    const days = Array.from({ length: 7 }, (_, i) =>
      getLoveIslandDailyGame(Date.UTC(2026, 8, 14 + i, 12)),
    );

    expect(days).toEqual([
      "boulder", // Mon
      "kraken", // Tue
      "boulder", // Wed
      "boulder", // Thu
      "kraken", // Fri
      "boulder", // Sat
      "kraken", // Sun
    ]);
  });

  it("switches at UTC midnight", () => {
    expect(getLoveIslandDailyGame(Date.UTC(2026, 8, 14, 23, 59))).toBe(
      "boulder",
    );
    expect(getLoveIslandDailyGame(Date.UTC(2026, 8, 15, 0, 0))).toBe("kraken");
  });
});

describe("Love Buttons", () => {
  const tile = (x: number, y: number): LovePushTile => ({ x, y });

  const round = (
    overrides: Partial<LoveButtonsRound> = {},
  ): LoveButtonsRound => ({
    roundId: 1,
    buttons: getLoveButtonsLayout(1),
    standing: {},
    ...createLoveButtonsHolds(),
    solvers: {},
    solved: false,
    ...overrides,
  });

  /** Everyone but the last button held, by `f1..f24`. */
  const allButOne = (): LoveButtonsRound => {
    const standing: Record<string, number> = {};
    for (let button = 0; button < LOVE_BUTTONS_COUNT - 1; button++) {
      standing[`f${button + 1}`] = button;
    }

    return round({ standing });
  };

  describe("walkable region", () => {
    it("is the ground a player can walk to from the centre, and nothing cut off from it", () => {
      const region = getLoveIslandWalkableRegion();
      const keys = new Set(region.map(toLovePushTileIndex));

      expect(region.length).toBeGreaterThan(300);
      expect(keys.has(toLovePushTileIndex(LOVE_PUSH_CENTRE))).toBe(true);
      region.forEach((spot) =>
        expect(isLoveIslandTileWalkable(spot)).toBe(true),
      );
      // Every tile has a walkable neighbour in the region - it's one piece
      region.forEach((spot) => {
        const linked = Object.values(LOVE_PUSH_DELTAS).some((delta) =>
          keys.has(
            toLovePushTileIndex(tile(spot.x + delta.x, spot.y + delta.y)),
          ),
        );
        expect(linked).toBe(true);
      });
      // The far shore is walkable ground, but there's no walking to it
      expect(isLoveIslandTileWalkable(tile(11, 35))).toBe(true);
      expect(keys.has(toLovePushTileIndex(tile(11, 35)))).toBe(false);
      // In tile order, so the room's copy lines up
      expect(region.map(toLovePushTileIndex)).toEqual(
        [...region.map(toLovePushTileIndex)].sort((a, b) => a - b),
      );
    });
  });

  describe("getLoveButtonsLayout", () => {
    it("deals every button onto reachable ground, spread out, the same for everyone", () => {
      const region = new Set(
        getLoveIslandWalkableRegion().map(toLovePushTileIndex),
      );

      [1, 2, 3, 17, 1_757_000_000].forEach((roundId) => {
        const buttons = getLoveButtonsLayout(roundId);

        expect(buttons).toHaveLength(LOVE_BUTTONS_COUNT);
        expect(new Set(buttons.map(toLovePushTileIndex)).size).toBe(
          LOVE_BUTTONS_COUNT,
        );
        buttons.forEach((button) =>
          expect(region.has(toLovePushTileIndex(button))).toBe(true),
        );
        buttons.forEach((a, i) =>
          buttons.slice(i + 1).forEach((b) => {
            expect(
              Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)),
            ).toBeGreaterThanOrEqual(LOVE_BUTTONS_MIN_SPACING);
          }),
        );
        expect(getLoveButtonsLayout(roundId)).toEqual(buttons);
      });
    });

    it("spreads them over the whole island, not just the clearing", () => {
      const buttons = getLoveButtonsLayout(1);
      const xs = buttons.map((b) => b.x);
      const ys = buttons.map((b) => b.y);

      // The clearing is roughly x 28..60, y 31..41; the deal reaches the
      // wharf to the west, the path north and the ground south of it
      expect(Math.min(...xs)).toBeLessThan(28);
      expect(Math.min(...ys)).toBeLessThan(31);
      expect(Math.max(...ys)).toBeGreaterThan(41);
    });

    it("puts the buttons somewhere new each round", () => {
      const first = getLoveButtonsLayout(1).map(toLovePushTileIndex);
      const second = getLoveButtonsLayout(2).map(toLovePushTileIndex);

      expect(
        first.filter((index) => second.includes(index)).length,
      ).toBeLessThan(LOVE_BUTTONS_COUNT / 2);
    });
  });

  describe("getLoveButtonAt", () => {
    const buttons = [tile(38, 35), tile(44, 35)];

    it("finds the button a pair of feet is on", () => {
      const centre = getLovePushTileCentre(buttons[1]);

      expect(getLoveButtonAt({ buttons, x: centre.x, y: centre.y })).toBe(1);
      expect(
        getLoveButtonAt({
          buttons,
          x: centre.x + LOVE_BUTTONS_HALF_SIZE,
          y: centre.y - LOVE_BUTTONS_HALF_SIZE,
        }),
      ).toBe(1);
      expect(
        getLoveButtonAt({
          buttons,
          x: centre.x + LOVE_BUTTONS_HALF_SIZE + 1,
          y: centre.y,
        }),
      ).toBe(LOVE_BUTTONS_NONE);
    });

    it("lets the room be more forgiving, for a position that lags behind", () => {
      const centre = getLovePushTileCentre(buttons[0]);
      const x = centre.x + LOVE_BUTTONS_HALF_SIZE + LOVE_BUTTONS_ROOM_SLACK;

      expect(getLoveButtonAt({ buttons, x, y: centre.y })).toBe(
        LOVE_BUTTONS_NONE,
      );
      expect(
        getLoveButtonAt({
          buttons,
          x,
          y: centre.y,
          slack: LOVE_BUTTONS_ROOM_SLACK,
        }),
      ).toBe(0);
    });
  });

  describe("standOnLoveButton", () => {
    it("records who is on what, and counts buttons and players apart", () => {
      let current = standOnLoveButton({
        round: round(),
        farmId: "a",
        button: 3,
        now,
      });
      current = standOnLoveButton({
        round: current,
        farmId: "b",
        button: 3,
        now,
      });
      current = standOnLoveButton({
        round: current,
        farmId: "c",
        button: 7,
        now,
      });

      expect(current.standing).toEqual({ a: 3, b: 3, c: 7 });
      expect(getLoveButtonsStoodOn(current).filter(Boolean)).toHaveLength(2);
      expect(getLoveButtonsPressedCount(current, now)).toBe(2);
      expect(getLoveButtonsStandingCount(current)).toBe(3);
      expect(current.solved).toBe(false);
    });

    it("moves a player who steps from one button to another", () => {
      const first = standOnLoveButton({
        round: round(),
        farmId: "a",
        button: 3,
        now,
      });
      const moved = standOnLoveButton({
        round: first,
        farmId: "a",
        button: 4,
        now,
      });

      expect(moved.standing).toEqual({ a: 4 });
      // The one they left holds for a while in their name
      expect(moved.heldUntil[3]).toBe(now + LOVE_BUTTONS_HOLD_MS);
      expect(moved.heldBy[3]).toBe("a");
      expect(getLoveButtonsPressedCount(moved, now)).toBe(2);
      expect(
        getLoveButtonsPressedCount(moved, now + LOVE_BUTTONS_HOLD_MS),
      ).toBe(1);
    });

    it("changes nothing for a stand it already has", () => {
      const first = standOnLoveButton({
        round: round(),
        farmId: "a",
        button: 3,
        now,
      });

      expect(
        standOnLoveButton({ round: first, farmId: "a", button: 3, now }),
      ).toBe(first);
    });

    it("takes a player off when they step off or leave", () => {
      const on = standOnLoveButton({
        round: round(),
        farmId: "a",
        button: 3,
        now,
      });

      const off = standOnLoveButton({
        round: on,
        farmId: "a",
        button: LOVE_BUTTONS_NONE,
        now,
      });
      expect(off.standing).toEqual({});
      expect(off.heldUntil[3]).toBe(now + LOVE_BUTTONS_HOLD_MS);
      expect(
        leaveLoveButtons({ round: on, farmId: "a", now }).standing,
      ).toEqual({});
      // Nothing to take off
      const empty = round();
      expect(leaveLoveButtons({ round: empty, farmId: "a" })).toBe(empty);
    });

    it("ignores a button the round doesn't have", () => {
      const on = standOnLoveButton({
        round: round(),
        farmId: "a",
        button: 3,
        now,
      });

      expect(
        standOnLoveButton({
          round: on,
          farmId: "b",
          button: LOVE_BUTTONS_COUNT,
          now,
        }).standing,
      ).toEqual({ a: 3 });
      expect(
        standOnLoveButton({ round: on, farmId: "b", button: 1.5, now })
          .standing,
      ).toEqual({ a: 3 });
      // ...and treats it as stepping off
      expect(
        standOnLoveButton({ round: on, farmId: "a", button: 99, now }).standing,
      ).toEqual({});
    });

    it("solves the round the moment the last button goes down, crediting everyone standing", () => {
      const nearly = allButOne();
      expect(getLoveButtonsPressedCount(nearly, now)).toBe(
        LOVE_BUTTONS_COUNT - 1,
      );
      expect(nearly.solved).toBe(false);

      // A second player on a held button doesn't finish it
      const shared = standOnLoveButton({
        round: nearly,
        farmId: "x",
        button: 0,
        now,
      });
      expect(shared.solved).toBe(false);

      const solved = standOnLoveButton({
        round: shared,
        farmId: "last",
        button: LOVE_BUTTONS_COUNT - 1,
        now,
      });

      expect(solved.solved).toBe(true);
      expect(solved.solvedAt).toBe(now);
      expect(solved.nextRoundAt).toBe(now + LOVE_BUTTONS_SOLVED_MS);
      expect(Object.keys(solved.solvers)).toHaveLength(LOVE_BUTTONS_COUNT + 1);
      expect(solved.solvers.last).toBe(1);
      expect(solved.solvers.x).toBe(1);
      expect(solved.solvers.f1).toBe(1);
    });

    it("freezes the standing map once solved - it's the record of who was there", () => {
      const solved = standOnLoveButton({
        round: allButOne(),
        farmId: "last",
        button: LOVE_BUTTONS_COUNT - 1,
        now,
      });

      expect(leaveLoveButtons({ round: solved, farmId: "f1" })).toBe(solved);
      expect(
        standOnLoveButton({ round: solved, farmId: "late", button: 2, now }),
      ).toBe(solved);
    });
  });

  describe("holds", () => {
    it("keeps a button down for the hold after the last player steps off", () => {
      const on = standOnLoveButton({
        round: round(),
        farmId: "a",
        button: 2,
        now,
      });
      const off = leaveLoveButtons({ round: on, farmId: "a", now });

      expect(getLoveButtonsStoodOn(off)[2]).toBe(false);
      expect(
        isLoveButtonHeld({ heldUntil: off.heldUntil, button: 2, now }),
      ).toBe(true);
      expect(getLoveButtonsPressed({ ...off, now })[2]).toBe(true);
      expect(
        getLoveButtonsPressed({
          ...off,
          now: now + LOVE_BUTTONS_HOLD_MS - 1,
        })[2],
      ).toBe(true);
      expect(
        getLoveButtonsPressed({ ...off, now: now + LOVE_BUTTONS_HOLD_MS })[2],
      ).toBe(false);
      // A fresh round holds nothing
      expect(
        isLoveButtonHeld({ heldUntil: round().heldUntil, button: 2, now }),
      ).toBe(false);
    });

    it("doesn't drop a button whose player steps straight onto another", () => {
      let current = allButOne();
      // f1 steps off button 0 and onto the last one within the hold
      current = leaveLoveButtons({ round: current, farmId: "f1", now });
      expect(getLoveButtonsPressedCount(current, now)).toBe(
        LOVE_BUTTONS_COUNT - 1,
      );

      const solved = standOnLoveButton({
        round: current,
        farmId: "f1",
        button: LOVE_BUTTONS_COUNT - 1,
        now: now + LOVE_BUTTONS_HOLD_MS / 2,
      });

      expect(solved.solved).toBe(true);
      // ...but not once the hold has run out
      const late = standOnLoveButton({
        round: current,
        farmId: "f1",
        button: LOVE_BUTTONS_COUNT - 1,
        now: now + LOVE_BUTTONS_HOLD_MS,
      });
      expect(late.solved).toBe(false);
    });

    it("credits whoever's hold is keeping a button down when it solves", () => {
      let current = allButOne();
      current = leaveLoveButtons({ round: current, farmId: "f2", now });
      const solved = standOnLoveButton({
        round: current,
        farmId: "last",
        button: LOVE_BUTTONS_COUNT - 1,
        now: now + LOVE_BUTTONS_HOLD_MS / 2,
      });

      expect(solved.solved).toBe(true);
      expect(solved.solvers.f2).toBe(1);
      expect(solved.solvers.last).toBe(1);
      expect(Object.keys(solved.solvers)).toHaveLength(LOVE_BUTTONS_COUNT);
    });

    it("hands a hold to whoever stepped off last, and someone standing on it takes over", () => {
      let current = standOnLoveButton({
        round: round(),
        farmId: "a",
        button: 5,
        now,
      });
      current = standOnLoveButton({
        round: current,
        farmId: "b",
        button: 5,
        now,
      });
      current = leaveLoveButtons({ round: current, farmId: "a", now });
      expect(current.heldBy[5]).toBe("a");
      // b is still on it - it's stood on, not held
      expect(getLoveButtonsStoodOn(current)[5]).toBe(true);

      current = leaveLoveButtons({
        round: current,
        farmId: "b",
        now: now + 3000,
      });
      expect(current.heldBy[5]).toBe("b");
      expect(current.heldUntil[5]).toBe(now + 3000 + LOVE_BUTTONS_HOLD_MS);
    });
  });

  describe("claims", () => {
    it("pays the clearing's box, like Lover's Push", () => {
      expect(LOVE_BUTTONS_PRIZE).toEqual({
        item: "Bronze Love Box",
        amount: 1,
      });
      expect(LOVE_BUTTONS_PRIZE).toEqual(LOVE_PUSH_PRIZE);
    });

    it("only pays players who were standing on a button", () => {
      expect(
        canClaimLoveButtons({
          state: INITIAL_FARM,
          wasStanding: false,
          roundId: 1,
          now,
        }),
      ).toBe(false);
      expect(
        canClaimLoveButtons({
          state: INITIAL_FARM,
          wasStanding: true,
          roundId: 1,
          now,
        }),
      ).toBe(true);
    });

    it("pays the same however many Love Charms have been claimed today", () => {
      const spent: GameState = {
        ...INITIAL_FARM,
        floatingIsland: {
          ...INITIAL_FARM.floatingIsland,
          prizeClaims: [
            { claimedAt: now - 1000, amount: 5, game: "love_dilemma" },
          ],
        },
      };

      expect(
        canClaimLoveButtons({
          state: spent,
          wasStanding: true,
          roundId: 1,
          now,
        }),
      ).toBe(true);
      expect(
        canClaimLoveButtons({
          state: vipFarm,
          wasStanding: true,
          roundId: 1,
          now,
        }),
      ).toBe(true);
    });

    it("pays once a day, and never the same round twice", () => {
      const claimed: GameState = {
        ...INITIAL_FARM,
        floatingIsland: {
          ...INITIAL_FARM.floatingIsland,
          prizeClaims: [
            {
              claimedAt: now - 1000,
              amount: 0,
              game: "love_buttons",
              roundId: 1,
            },
          ],
        },
      };

      expect(hasClaimedLoveButtonsToday({ state: claimed, now })).toBe(true);
      expect(
        canClaimLoveButtons({
          state: claimed,
          wasStanding: true,
          roundId: 1,
          now,
        }),
      ).toBe(false);
      expect(
        canClaimLoveButtons({
          state: claimed,
          wasStanding: true,
          roundId: 2,
          now,
        }),
      ).toBe(false);
      expect(
        canClaimLoveButtons({
          state: claimed,
          wasStanding: true,
          roundId: 2,
          now: now + ONE_DAY,
        }),
      ).toBe(true);
      // A Lover's Push claim is a different game's
      const pushed: GameState = {
        ...INITIAL_FARM,
        floatingIsland: {
          ...INITIAL_FARM.floatingIsland,
          prizeClaims: [
            { claimedAt: now - 1000, amount: 0, game: "love_push", roundId: 1 },
          ],
        },
      };
      expect(
        canClaimLoveButtons({
          state: pushed,
          wasStanding: true,
          roundId: 1,
          now,
        }),
      ).toBe(true);
    });
  });

  describe("local mode", () => {
    it("starts with the round's buttons and nobody on them", () => {
      const local = createLoveButtonsLocalRound(now, 5);

      expect(local.roundId).toBe(5);
      expect(local.buttons).toEqual(getLoveButtonsLayout(5));
      expect(local.standing).toEqual({});
      expect(local.solved).toBe(false);
      expect(isLoveButtonsLocalBot("bot-0")).toBe(true);
      expect(isLoveButtonsLocalBot("123")).toBe(false);
    });

    it("has the crowd step on one at a time, leaving the last for the player", () => {
      let local = createLoveButtonsLocalRound(now);

      local = tickLoveButtonsLocalRound({ round: local, now: now + 100 });
      expect(getLoveButtonsPressedCount(local, now)).toBe(0);

      for (let step = 1; step <= LOVE_BUTTONS_COUNT + 3; step++) {
        local = tickLoveButtonsLocalRound({
          round: local,
          now: now + step * LOVE_BUTTONS_LOCAL_BOT_STEP_MS,
        });
      }

      expect(getLoveButtonsPressedCount(local, now + 60_000)).toBe(
        LOVE_BUTTONS_COUNT - 1,
      );
      expect(local.solved).toBe(false);
      Object.keys(local.standing).forEach((id) =>
        expect(isLoveButtonsLocalBot(id)).toBe(true),
      );

      // The player takes the last one
      const free = getLoveButtonsStoodOn(local).indexOf(false);
      const solved = standOnLoveButton({
        round: local,
        farmId: "me",
        button: free,
        now: now + 60_000,
      });

      expect(solved.solved).toBe(true);
      expect(solved.solvers.me).toBe(1);
    });

    it("moves a bot along when the player joins it on a button", () => {
      let local = createLoveButtonsLocalRound(now);
      let at = now;
      const tick = () => {
        at += LOVE_BUTTONS_LOCAL_BOT_STEP_MS;
        local = tickLoveButtonsLocalRound({ round: local, now: at });
      };

      tick();
      const [bot, taken] = Object.entries(local.standing)[0];
      expect(isLoveButtonsLocalBot(bot)).toBe(true);

      // The player stands where the bot is - next tick it moves off
      local = standOnLoveButton({
        round: local,
        farmId: "me",
        button: taken,
        now: at,
      });
      tick();

      expect(local.standing.me).toBe(taken);
      expect(local.standing[bot]).not.toBe(taken);
      expect(getLoveButtonsStoodOn(local).filter(Boolean)).toHaveLength(2);
    });

    it("solves once the player is on a button and the crowd has the rest, then deals fresh buttons", () => {
      let local = createLoveButtonsLocalRound(now);
      local = standOnLoveButton({ round: local, farmId: "me", button: 0, now });

      let at = now;
      for (
        let step = 0;
        step < LOVE_BUTTONS_COUNT + 2 && !local.solved;
        step++
      ) {
        at += LOVE_BUTTONS_LOCAL_BOT_STEP_MS;
        local = tickLoveButtonsLocalRound({ round: local, now: at });
      }

      expect(local.solved).toBe(true);
      expect(local.solvers.me).toBe(1);
      expect(tickLoveButtonsLocalRound({ round: local, now: at + 1000 })).toBe(
        local,
      );

      const next = tickLoveButtonsLocalRound({
        round: local,
        now: (local.nextRoundAt ?? 0) + 1,
      });
      expect(next.roundId).toBe(2);
      expect(next.buttons).toEqual(getLoveButtonsLayout(2));
      expect(next.standing).toEqual({});
      expect(next.solved).toBe(false);
    });
  });
});
