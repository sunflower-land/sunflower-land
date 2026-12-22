import type { GameState } from "features/game/types/game";
import { CONFIG } from "lib/config";
import { TEAM_USERNAMES } from "./access";

export const RONIN_AIRDROP_ENDDATE = new Date("2025-11-04T00:00:00Z");

// Ronin Waypoint (and the migration flow / transfer option for it) stops being
// available after Ronin's Waypoint migration window closes (7-11 Dec 2026)
export const WAYPOINT_WALLET_ENDDATE = new Date("2026-12-12T00:00:00Z");

export const isWaypointWalletDisabled = () =>
  Date.now() >= WAYPOINT_WALLET_ENDDATE.getTime();

export const adminFeatureFlag = ({ wardrobe, inventory }: GameState) =>
  CONFIG.NETWORK === "amoy" ||
  (!!((wardrobe["Gift Giver"] ?? 0) > 0) && !!inventory["Beta Pass"]?.gt(0));

const usernameFeatureFlag = (game: GameState) => {
  return (
    testnetFeatureFlag() ||
    TEAM_USERNAMES.map((name) => name.toLowerCase()).includes(
      game.username?.toLowerCase() ?? "",
    )
  );
};

export const betaFeatureFlag = ({ inventory }: GameState) =>
  CONFIG.NETWORK === "amoy" || !!inventory?.["Beta Pass"]?.gt(0);

export const testnetFeatureFlag = () => CONFIG.NETWORK === "amoy";

const localStorageFeatureFlag = (key: string) =>
  !!localStorage.getItem(key) === true;

const testnetLocalStorageFeatureFlag = (key: string) => () => {
  // `localStorage[key] = "off"` force-disables even on testnet/dev — the
  // parity harness uses this to capture the legacy surface side-by-side.
  if (localStorage.getItem(key) === "off") return false;
  return testnetFeatureFlag() || localStorageFeatureFlag(key);
};

const timePeriodFeatureFlag =
  ({ start, end }: TimeBasedFeatureWindow) =>
  () =>
  (now: number) => {
    if (end === null) {
      return testnetFeatureFlag() || now >= start.getTime();
    }

    return (
      (testnetFeatureFlag() || now > start.getTime()) && now < end.getTime()
    );
  };

const betaTimePeriodFeatureFlag =
  ({ start, end }: TimeBasedFeatureWindow) =>
  (game: GameState) =>
  (now: number) => {
    if (end === null) {
      return betaFeatureFlag(game) || now >= start.getTime();
    }

    return (
      (betaFeatureFlag(game) || now >= start.getTime()) && now < end.getTime()
    );
  };

// Beta Pass holders get the feature from `betaStart`, everyone else from
// `start`. Testnet bypasses both dates. Nobody bypasses the end date.
const betaEarlyAccessTimePeriodFeatureFlag =
  ({ start, end, betaStart }: TimeBasedFeatureWindow) =>
  (game: GameState) =>
  (now: number) => {
    const started =
      testnetFeatureFlag() ||
      now >= start.getTime() ||
      (!!betaStart && betaFeatureFlag(game) && now >= betaStart.getTime());

    return started && (end === null || now < end.getTime());
  };

export type FeatureFlag = (game: GameState) => boolean;

/**
 * @param start - The start date of the feature.
 * @param end - The end date of the feature. If null, the feature is available indefinitely.
 * @param betaStart - An earlier start date for Beta Pass holders. Only read by
 * `betaEarlyAccessTimePeriodFeatureFlag`.
 */
export type TimeBasedFeatureWindow = {
  start: Date;
  end: Date | null;
  betaStart?: Date;
};

export const TIME_BASED_FEATURE_FLAG_WINDOWS = {
  TICKETS_FROM_COIN_NPC: { start: new Date("2026-02-24T00:00:00Z"), end: null },
  TICKETS_FROM_FLOWER_NPC: {
    start: new Date("2026-05-11T00:00:00Z"),
    end: null,
  },
  HALLOWEEN_2026_EVENT_FLAG: {
    start: new Date("2026-10-26T00:00:00Z"),
    end: new Date("2026-11-02T00:00:00Z"),
  },
  HOLIDAY_2026_EVENT_FLAG: {
    start: new Date("2026-12-21T00:00:00Z"),
    end: new Date("2027-01-04T00:00:00Z"),
  },
  // Ascension Age chapter VIP perk: VIP holders expand their land 10% faster.
  // Live from Mon 10th Aug 2026 (when the chapter's tasks begin) until the
  // chapter ends — the end date must match CHAPTERS["Ascension Age"].endDate.
  // Testnet bypasses the start date so testers can verify ahead of the cutover.
  ASCENSION_AGE_VIP_EXPANSION: {
    start: new Date("2026-08-10T00:00:00Z"),
    end: new Date("2026-11-02T00:00:00Z"),
  },
  // Cave Dwellers chapter VIP perk: a 10% chance of +1 Beetle per Beetle tile.
  // Live from Mon 9th Nov 2026 (when the chapter's tasks begin) until the
  // chapter ends - the end date must match CHAPTERS["Cave Dwellers"].endDate.
  CAVE_DWELLERS_VIP_BEETLE: {
    start: new Date("2026-11-09T00:00:00Z"),
    end: new Date("2027-02-01T00:00:00Z"),
  },
  // Chapter 16 weather (events, Weather Shop, forecast). Beta Pass holders
  // and testnet before the start; everyone from Mon 7th Dec 2026.
  WEATHER: { start: new Date("2026-12-07T00:00:00Z"), end: null },
  // Per-food pet request XP, the Truffle recipes as hard requests, and pets
  // only requesting foods the player can cook. Beta Pass holders from Wed 16
  // Dec 2026, everyone from Fri 18 Dec 2026. Mirrored in the other repo.
  PET_FOOD_REBALANCE: {
    start: new Date("2026-12-18T00:00:00Z"),
    end: null,
    betaStart: new Date("2026-12-16T00:00:00Z"),
  },
} satisfies Record<string, TimeBasedFeatureWindow>;

/** All time-based flags receive the full window; start-only helpers ignore `end`. */
export type TimeBasedFeatureFlag = (
  window: TimeBasedFeatureWindow,
) => (game: GameState) => (now: number) => boolean;

export type TimeBasedFeatureName = keyof typeof TIME_BASED_FEATURE_FLAG_WINDOWS;

export const TIME_BASED_FEATURE_FLAGS: Record<
  TimeBasedFeatureName,
  TimeBasedFeatureFlag
> = {
  TICKETS_FROM_COIN_NPC: timePeriodFeatureFlag,
  TICKETS_FROM_FLOWER_NPC: timePeriodFeatureFlag,
  HALLOWEEN_2026_EVENT_FLAG: betaTimePeriodFeatureFlag,
  HOLIDAY_2026_EVENT_FLAG: betaTimePeriodFeatureFlag,
  ASCENSION_AGE_VIP_EXPANSION: timePeriodFeatureFlag,
  CAVE_DWELLERS_VIP_BEETLE: timePeriodFeatureFlag,
  WEATHER: betaTimePeriodFeatureFlag,
  PET_FOOD_REBALANCE: betaEarlyAccessTimePeriodFeatureFlag,
};

/**
 * @param featureName - The name of the feature to check access for.
 * @param startTime - Instant to evaluate access at (e.g. order `createdAt` or `Date.now()`).
 * @param game - The game state.
 * @returns True if the player has access to the feature at `startTime`, false otherwise.
 */
export function hasTimeBasedFeatureAccess({
  featureName,
  now,
  game,
}: {
  featureName: TimeBasedFeatureName;
  game: GameState;
  now: number;
}) {
  const window = TIME_BASED_FEATURE_FLAG_WINDOWS[featureName];
  return TIME_BASED_FEATURE_FLAGS[featureName](window)(game)(now);
}

/*
 * How to Use:
 * Add the feature name to this list when working on a new feature.
 * When the feature is ready for public release, delete the feature from this list.
 *
 * Do not delete JEST_TEST.
 */
const FEATURE_FLAGS = {
  // For testing
  JEST_TEST: betaFeatureFlag,

  // Permanent Feature Flags
  ADMIN_DASHBOARDS: usernameFeatureFlag,
  AIRDROP_PLAYER: adminFeatureFlag,

  // Shows the admin "Create / End Giveaway" controls on the town-hall giveaway
  // board. The server enforces the real allowlist (GIVEAWAY_ADMIN_FARM_IDS), so
  // this only gates the UI. Open to everyone in local development.
  GIVEAWAY_ADMIN: (game: GameState) =>
    import.meta.env.DEV || usernameFeatureFlag(game) || adminFeatureFlag(game),
  STREAMER_HAT: (game) =>
    (game.wardrobe["Streamer Hat"] ?? 0) > 0 || testnetFeatureFlag(),

  // Temporary Feature Flags

  FACE_RECOGNITION_TEST: betaFeatureFlag,
  // The developer-options button that forces a captcha on your own farm
  TRIGGER_CAPTCHA: betaFeatureFlag,
  // Buddy slots and the Community Bin. Team usernames on mainnet,
  // everyone on testnet.
  BUDDIES: usernameFeatureFlag,
  // "Boost for Rewards": repost our latest X posts for a food box.
  X_BOOST: betaFeatureFlag,
  // The one-day weather events, and their values, from 21 December 2026
  // instead of 28 December (BETA_ONE_DAY_WEATHER_FROM). Mirrored in the server.
  ONE_DAY_WEATHER_EARLY_ACCESS: betaFeatureFlag,
  // Hold a placed item on the farm to pick it up and move it, without
  // entering landscaping mode.
  HOLD_TO_MOVE: betaFeatureFlag,
  // The camera button in landscaping mode: a photo of the whole farm.
  PHOTO_MODE: betaFeatureFlag,
  LEDGER: testnetLocalStorageFeatureFlag("ledger"),

  // Plaza rooms built for ~600 players: the compact movement channel and
  // reconnection. Mirrored on the server.
  PLAZA_SCALE: testnetFeatureFlag,

  EASTER: () => false,

  STREAM_STAGE_ACCESS: adminFeatureFlag,

  MODERATOR: (game) =>
    !!((game.wardrobe.Halo ?? 0) > 0) && !!game.inventory["Beta Pass"]?.gt(0),

  // Admin testers (Gift Giver + Beta Pass, or testnet) can buy, grow, cook and
  // trade the Chapter Crop Week items before CHAPTER_CROP_WEEK.startDate so the
  // run can be tested on mainnet. Everyone else waits for the event window —
  // see hasChapterCropWeekAccess. Remove once the event is live for all.
  CHAPTER_CROP_WEEK_EARLY_ACCESS: adminFeatureFlag,
} satisfies Record<string, FeatureFlag>;

export type FeatureName = keyof typeof FEATURE_FLAGS;

export const hasFeatureAccess = (game: GameState, featureName: FeatureName) => {
  return FEATURE_FLAGS[featureName](game);
};

/**
 * The feature names currently gated behind `betaFeatureFlag` (Beta Pass /
 * testnet). Derived from FEATURE_FLAGS by identity so this list can't drift
 * from the flags it's reporting on - a feature only needs to be flagged with
 * betaFeatureFlag once to show up here, nothing else to maintain.
 */
export const BETA_FEATURE_NAMES = (
  Object.keys(FEATURE_FLAGS) as FeatureName[]
).filter((name) => FEATURE_FLAGS[name] === betaFeatureFlag);
