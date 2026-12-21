import { GUARDIAN_BOOST, type SeasonGuardianName } from "./getActiveGuardian";
import { isOneDayWeather } from "../types/weather";
import type { WeatherItemName } from "../types/weatherItems";
import { getKeys } from "lib/object";
import { populateSeason } from "./season";
import type {
  BoostHistoryWindow,
  CropFertiliser,
  FruitFertiliser,
  GameState,
  GreenhouseFertiliser,
  PlacedItem,
} from "../types/game";
import {
  getCollectibleExpiry,
  type TemporaryCollectibleName,
} from "./collectibleBuilt";
import { getCollectiblesAcrossLocations } from "./getCollectiblesAcrossLocations";
import { hasTimeBasedFeatureAccess } from "lib/flags";
import {
  getWeatherEvents,
  getWeatherItemCoverWindows,
  isCoveredByGuardian,
  WEATHER_LOOKBACK_MS,
} from "./weatherItemCover";
import type { AnimalType } from "../types/animals";
import type { CookingBuildingName } from "../types/buildings";
import type { RockName } from "../types/resources";
import type { GreenHouseCropName } from "../types/crops";
import type { GreenHouseFruitName } from "../types/fruits";

/**
 * Speed-rate boost model ("Clash of Clans builder/research potion").
 *
 * Instead of locking a one-time duration discount in when an action starts, a
 * temporary boost is a RATE multiplier that applies over its active wall-clock
 * window. A task needs `baseDurationMs` of "work"; work accrues at the effective
 * speed at each instant (1× normally, the product of any covering windows during
 * overlaps, e.g. two 1.35× boosts → 1.8225×). The task is ready when accrued
 * work reaches `baseDurationMs`.
 *
 * Because a window is fully determined by the boost's `createdAt`/`removedAt`,
 * the ready time is DERIVED live — which is what makes the boost credit only the
 * overlap and apply retroactively to tasks already in progress.
 */
export type BoostWindow = { from: number; to: number; speed: number };

/**
 * Speed multipliers for the windowed crop-plot boosts — the single place to tune
 * them. Stacking is multiplicative (effective speed = product of active boosts).
 * `sunshowerGuardian` is a season Guardian's own window during a sunshower; it
 * stacks on the sunshower's rate (2× × 2× = 4×) while the Guardian is placed.
 */
export const CROP_PLOT_BOOST_SPEED = {
  "Sparrow Shrine": 1.35,
  "Harvest Hourglass": 1.35,
  "Super Totem": 2,
  "Time Warp Totem": 2,
  "Power hour": 2,
  // Per-crop fertilisers (not collectibles); windowed via getCropFertiliserWindows.
  // Sproutroot Surprise's +0.2 yield is separate — only its grow-time half is here.
  "Rapid Root": 2,
  "Sproutroot Surprise": 2,
  sunshower: 2,
  sunshowerGuardian: 2,
} as const;

/**
 * Speed multipliers for the windowed tree (wood) recovery boosts — the single
 * place to tune them. Stacking is multiplicative; Super & Time Warp Totem share
 * the same 2× and merge so they don't stack with each other.
 */
export const TREE_BOOST_SPEED = {
  "Super Totem": 2,
  "Time Warp Totem": 2,
  "Timber Hourglass": 1.35,
  "Badger Shrine": 1.35,
} as const;

/**
 * Speed multipliers for the windowed mine/rock recovery boosts — the single
 * place to tune them. Stacking is multiplicative; Super & Time Warp Totem share
 * the same 2× and merge so they don't stack with each other. Coverage differs by
 * resource (see `getMineBoostWindows`): Badger Shrine speeds up stone, Mole
 * Shrine speeds up iron/gold/crimstone, and Ore Hourglass + the totems speed up
 * stone/iron/gold.
 */
export const MINE_BOOST_SPEED = {
  "Super Totem": 2,
  "Time Warp Totem": 2,
  "Ore Hourglass": 2,
  "Badger Shrine": 1.35,
  "Mole Shrine": 1.35,
} as const;

/**
 * Speed multipliers for the windowed (patch) fruit growth boosts — the single
 * place to tune them. Stacking is multiplicative; Super & Time Warp Totem share
 * the same 2× and merge so they don't stack with each other. Orchard Hourglass
 * and Toucan Shrine (a fruit-recovery-TIME pet shrine, not a yield boost) are
 * both 1.35×. This table is PATCH-fruit-only — greenhouse fruit (Grape) is
 * windowed via `GREENHOUSE_BOOST_SPEED` instead.
 */
export const FRUIT_BOOST_SPEED = {
  "Super Totem": 2,
  "Time Warp Totem": 2,
  "Orchard Hourglass": 1.35,
  "Toucan Shrine": 1.35,
  // Per-patch fertiliser (not a collectible); windowed via getTurbofruitMixWindows.
  "Turbofruit Mix": 1.25,
} as const;

export const FLOWER_BOOST_SPEED = {
  "Blossom Hourglass": 1.35,
  // Moth Shrine is a MIXED boost: only its grow-TIME half is windowed here; its
  // +1-flower yield critical-hit stays baked in getFlowerAmount (harvestFlower).
  "Moth Shrine": 1.35,
} as const;

/**
 * Speed multiplier for the windowed oil-reserve recovery boost. Oil's only
 * temporary boost is the Stag Shrine (no totems apply to oil, mirroring flowers).
 * Stag Shrine is a MIXED boost: only its recovery-TIME half is windowed here; its
 * +15 bonus-oil yield (every 3rd drill) stays baked in getOilDropAmount.
 */
export const OIL_BOOST_SPEED = {
  "Stag Shrine": 1.35,
} as const;

/**
 * Speed multipliers for the windowed animal-sleep boosts — the only two
 * temporary boosts on an animal's sleep (no totems apply, mirroring oil and
 * flowers). Which one covers an animal is decided by its type, so they never
 * stack with each other: Collie Shrine speeds up Cows and Sheep, Bantam Shrine
 * Chickens. Both are MIXED boosts — only their sleep-TIME half is windowed here;
 * their ×0.95 feed-cost half stays baked in `getBoostedFoodQuantity`.
 */
export const ANIMAL_BOOST_SPEED = {
  "Collie Shrine": 1.35,
  "Bantam Shrine": 1.35,
} as const;

/**
 * The shrine covering each animal's sleep. Partial on purpose: an animal with
 * no entry (Pigs) gets no shrine windows. Do not reintroduce a fallback - each
 * shrine's buff copy names the animals it covers, so inheriting another
 * animal's shrine would grant a boost the UI never advertises.
 */
export const ANIMAL_SLEEP_SHRINE: Partial<
  Record<AnimalType, keyof typeof ANIMAL_BOOST_SPEED>
> = {
  Chicken: "Bantam Shrine",
  Cow: "Collie Shrine",
  Sheep: "Collie Shrine",
};

/**
 * Speed multipliers for the windowed cooking boosts — the single place to tune
 * them. Stacking is multiplicative; Super & Time Warp Totem share the same 2× and
 * merge so they don't stack with each other. Each value is the reciprocal of the
 * legacy baked multiplier it replaces, so a boost covering a whole cook produces
 * exactly the old time (Gourmet Hourglass ×0.5 → 2×, Boar Shrine ×0.8 → 1.25×).
 * Legendary Shrine and Boar Shrine are MIXED boosts: only their cook-TIME half is
 * windowed here; their yield halves stay baked. Building oil is NOT here — it is
 * per-building fuel denominated in WORK, not a wall-clock window.
 */
export const COOKING_BOOST_SPEED = {
  "Super Totem": 2,
  "Time Warp Totem": 2,
  "Gourmet Hourglass": 2,
  "Legendary Shrine": 2,
  "Boar Shrine": 1.25,
} as const;

/**
 * Speed multipliers for the windowed CRAFTING BOX boosts — the single place to
 * tune them. Stacking is multiplicative; Super & Time Warp Totem share the same 2×
 * and merge so they don't stack with each other.
 *
 * The two rates differ in kind, deliberately. The totems' 2× is the exact
 * reciprocal of the legacy baked ×0.5. Fox Shrine's 1.35 is NOT the reciprocal of
 * its legacy ×0.75 (that would be 1.333) — it is the house rate every windowed
 * ×0.75 boost shipped with (Sparrow, Harvest, Timber, Badger, Mole, Orchard,
 * Toucan, Blossom, Moth, Stag, Collie, Bantam), so a Fox Shrine covering a whole
 * craft is marginally faster than the old bake rather than exactly equal to it.
 *
 * Fox Shrine's OTHER half is NOT here: the 10% instant-craft proc is a discrete
 * prng roll at queue time, not a rate over an interval, so it cannot be a window.
 * It stays a start-time roll yielding `baseDurationMs = 0` (the shape cooking's
 * Instant Gratification uses) and keeps its `boostsUsed` entry.
 *
 * Sol & Luna (×0.5) and Architect Ruler (×0.75) are PERMANENT wearables, so they
 * stay baked into `baseDurationMs` and stay in `boostsUsed`.
 */
export const CRAFTING_BOOST_SPEED = {
  "Super Totem": 2,
  "Time Warp Totem": 2,
  "Fox Shrine": 1.35,
} as const;

/**
 * Speed multipliers for the windowed greenhouse growth boosts — the single place
 * to tune them. Stacking is multiplicative; Super & Time Warp Totem share the
 * same 2× and merge so they don't stack with each other. Coverage differs by
 * plant (see `getGreenhouseBoostWindows`): Harvest Hourglass speeds up the
 * greenhouse CROPS (Rice/Olive) and Orchard Hourglass the greenhouse FRUIT
 * (Grape). Orchard-on-Grape is a windowed-model ADDITION — the legacy baked
 * path never applied it to greenhouse fruit (hourglasses now cover their whole
 * activity, mirroring Harvest-on-greenhouse-crops). Tortoise Shrine is a
 * MIXED-activity boost: this is only its greenhouse half; its crop-machine half
 * is windowed separately in `CROP_MACHINE_BOOST_SPEED`.
 */
export const GREENHOUSE_BOOST_SPEED = {
  "Super Totem": 2,
  "Time Warp Totem": 2,
  "Harvest Hourglass": 1.35,
  "Orchard Hourglass": 1.35,
  "Tortoise Shrine": 1.5,
  // Per-pot fertiliser (not a collectible); windowed via getGreenhouseGlowWindows.
  "Greenhouse Glow": 1.25,
} as const;

/**
 * Speed multiplier for the windowed crop-machine growth boost. The Tortoise
 * Shrine is the crop machine's ONLY temporary boost (no totems or hourglasses
 * apply — the Harvest Hourglass does not cover the machine). The value is the
 * exact reciprocal of the legacy baked ×0.9, so a shrine covering a whole pack
 * reproduces the old time to the millisecond (deliberately NOT rounded, unlike
 * the shrine's greenhouse half). Tortoise Shrine is a MIXED-activity boost:
 * this is its crop-machine half; the greenhouse half lives in
 * `GREENHOUSE_BOOST_SPEED`.
 */
export const CROP_MACHINE_BOOST_SPEED = {
  "Tortoise Shrine": 10 / 9,
} as const;

/**
 * The farm buff for completing the Codex collections ("Codex Legend"). It
 * speeds up everything on the farm with a boostable timer while the Codex stays
 * complete, and stacks with every other boost.
 */
export const CODEX_BUFF_SPEED = 1.25;

/** Kept up to date by `syncCodexBuff` as content is added and completed. */
export const getCodexBuffWindows = (game: GameState): BoostWindow[] =>
  (game.codex?.buffWindows ?? [])
    .map(({ from, to }) => ({
      from,
      // Far future rather than Infinity, to keep the segment maths finite
      to: to ?? Number.MAX_SAFE_INTEGER,
      speed: CODEX_BUFF_SPEED,
    }))
    .filter(({ from, to }) => to > from);

export const isCodexBuffActive = (game: GameState, now: number) =>
  getCodexBuffWindows(game).some(({ from, to }) => from <= now && now < to);

/**
 * Every Power Hour window: the current buff (1h from activation) plus earlier
 * ones archived into `boostHistory` when a new Power Hour replaced them (see
 * `applyBuff`). An archived window matching the current buff isn't counted
 * twice, and overlaps merge rather than stack.
 */
export const getPowerHourWindows = (game: GameState): BoostWindow[] => {
  const speed = CROP_PLOT_BOOST_SPEED["Power hour"];
  const buff = game.buffs?.["Power hour"];

  const live =
    buff?.startedAt === undefined
      ? []
      : [
          {
            from: buff.startedAt,
            to: buff.startedAt + buff.durationMS,
            speed,
          },
        ];

  const history = (game.boostHistory?.["Power hour"] ?? [])
    .filter((window) => window.from !== buff?.startedAt)
    .map(({ from, to }) => ({ from, to, speed }));

  return mergeWindows([...live, ...history].filter((w) => w.to > w.from));
};

/**
 * Window for the live sunshower calendar event, if one has started. Sunshower
 * lasts until the END of the (UTC) day it began on — not a rolling 24h — so the
 * window runs from `startedAt` to the next UTC midnight.
 */
const getLiveSunshowerWindow = (game: GameState): BoostWindow | undefined => {
  const startedAt = game.calendar?.sunshower?.startedAt;
  if (startedAt === undefined) return undefined;

  const day = new Date(startedAt);
  const to = Date.UTC(
    day.getUTCFullYear(),
    day.getUTCMonth(),
    day.getUTCDate() + 1,
  );

  return { from: startedAt, to, speed: CROP_PLOT_BOOST_SPEED.sunshower };
};

/**
 * Every recorded sunshower window, plus the live one if it hasn't been recorded.
 * A sunshower is recorded into `boostHistory` when it triggers, and the record
 * outlives the calendar entry, which is deleted at the first load after the
 * sunshower day. The live window only applies to a sunshower triggered before
 * recording existed. The API does the recording (the FE never deletes calendar
 * events).
 */
export const getSunshowerWindows = (game: GameState): BoostWindow[] => {
  const history = (game.boostHistory?.Sunshower ?? []).map(({ from, to }) => ({
    from,
    to,
    speed: CROP_PLOT_BOOST_SPEED.sunshower,
  }));

  const live = getLiveSunshowerWindow(game);
  if (!live || history.some((window) => window.from === live.from)) {
    return history;
  }

  return [live, ...history];
};

/** The season Guardian of the season `at` falls in. */
export const getSeasonGuardian = (
  at: number,
): SeasonGuardianName | undefined => {
  const { season } = populateSeason(at);

  return getKeys(GUARDIAN_BOOST).find(
    (name) => GUARDIAN_BOOST[name].season === season,
  );
};

/**
 * When a Guardian was placed: each placement since its `placedAt` (one placed
 * before tracking existed counts as placed since 0) and, once lifted, its
 * `boostHistory` periods (see `syncGuardianPlacements`).
 */
export const getGuardianPlacedPeriods = (
  game: GameState,
  guardian: SeasonGuardianName,
): { from: number; to: number }[] => [
  ...getCollectiblesAcrossLocations(game, guardian)
    .filter((placement) => !!placement.coordinates)
    .map((placement) => ({
      from: placement.placedAt ?? 0,
      to: Number.MAX_SAFE_INTEGER,
    })),
  ...(game.boostHistory?.[guardian] ?? []),
];

/**
 * The farm's weather events that start once the Weather flag is on for it,
 * so a window never applies from before the farm had weather.
 */
const getLiveWeatherEvents = (game: GameState) =>
  getWeatherEvents(game).filter(({ startAt }) =>
    hasTimeBasedFeatureAccess({
      featureName: "WEATHER",
      game,
      now: startAt,
    }),
  );

/**
 * `windows` from `WEATHER_LOOKBACK_MS` before `now` on, when `now` is given:
 * what a node placed back at `now` banks its lifted work against. Without
 * `now`, every window.
 */
const withinWeatherLookback = (
  windows: BoostWindow[],
  now?: number,
): BoostWindow[] =>
  now === undefined
    ? windows
    : windows
        .map((window) => ({
          ...window,
          from: Math.max(window.from, now - WEATHER_LOOKBACK_MS),
        }))
        .filter((window) => window.to > window.from);

/**
 * Crop growth during a weather Sun Shower: 2×, 3× while either the Shade Cloth
 * or the season's Guardian covers it, 4× while both do.
 */
const SUN_SHOWER_SPEED = { base: 2, boosted: 3, both: 4 } as const;

/** Before ONE_DAY_WEATHER_FROM. Delete once nothing reads those events. */
const MULTI_DAY_SUN_SHOWER_SPEED = {
  base: 1.3,
  boosted: 1.6,
  both: 2,
} as const;

/** The speeds of `game`'s Sun Shower starting at `startAt`. */
export const getSunShowerSpeeds = (startAt: number, game: GameState) =>
  isOneDayWeather(startAt, game)
    ? SUN_SHOWER_SPEED
    : MULTI_DAY_SUN_SHOWER_SPEED;

/**
 * The crop-plot windows of every scheduled weather Sun Shower (Weather flag).
 * Each Sun Shower is cut wherever the Shade Cloth's cover or the Guardian's
 * placement starts or stops, and each piece gets one speed from
 * `getSunShowerSpeeds`, so the pieces never overlap each other.
 */
export const getWeatherSunShowerWindows = (
  game: GameState,
  now?: number,
): BoostWindow[] =>
  withinWeatherLookback(getEveryWeatherSunShowerWindow(game), now);

const getEveryWeatherSunShowerWindow = (game: GameState): BoostWindow[] => {
  const events = getLiveWeatherEvents(game);
  const cloth = getWeatherItemCoverWindows({
    game,
    item: "Shade Cloth",
    events,
  });
  const covers = (periods: { from: number; to: number }[], at: number) =>
    periods.some((period) => period.from <= at && at < period.to);

  return events
    .filter((event) => event.name === "sunshower")
    .flatMap((event) => {
      const speeds = getSunShowerSpeeds(event.startAt, game);
      const guardian = getSeasonGuardian(event.startAt);
      const placed = guardian ? getGuardianPlacedPeriods(game, guardian) : [];

      const cuts = [
        event.startAt,
        event.endAt,
        ...[...cloth, ...placed].flatMap(({ from, to }) => [from, to]),
      ].filter((at) => at >= event.startAt && at <= event.endAt);
      const points = [...new Set(cuts)].sort((a, b) => a - b);

      const windows: BoostWindow[] = [];
      points.slice(0, -1).forEach((from, index) => {
        const to = points[index + 1];
        const withCloth = covers(cloth, from);
        const withGuardian = covers(placed, from);
        const speed =
          withCloth && withGuardian
            ? speeds.both
            : withCloth || withGuardian
              ? speeds.boosted
              : speeds.base;

        const last = windows[windows.length - 1];
        if (last && last.to === from && last.speed === speed) {
          last.to = to;
        } else {
          windows.push({ from, to, speed });
        }
      });

      return windows;
    });
};

/** Every resource node's speed while a Flood is unprotected. */
export const FLOOD_SPEED = 0.5;

/**
 * The stretches of every scheduled weather Flood that nothing protects
 * (Weather flag): each Flood its season's Guardian wasn't out for at the
 * start, minus the time a Sandbag covered it. Resource nodes run at
 * `FLOOD_SPEED` there, and honey at half rate.
 */
export const getWeatherFloodWindows = (
  game: GameState,
  now?: number,
): BoostWindow[] =>
  withinWeatherLookback(getEveryWeatherFloodWindow(game), now);

const getEveryWeatherFloodWindow = (game: GameState): BoostWindow[] => {
  const events = getLiveWeatherEvents(game);
  const floods = events
    .filter((event) => event.name === "flood")
    .filter((event) => !isCoveredByGuardian(game, event))
    .map((event) => ({
      from: event.startAt,
      to: event.endAt,
      speed: FLOOD_SPEED,
    }));

  return withoutWindows(
    floods,
    getWeatherItemCoverWindows({ game, item: "Sandbag", events }),
  );
};

/**
 * A season Guardian's own speed windows: each period a Guardian for the
 * sunshower day's season was placed, clipped to that sunshower. They stack on
 * the sunshower's windows, so a Guardian placed all day gives 4× and one placed,
 * removed or placed back mid-day only speeds up the time it was actually out.
 * Placed periods come from each placement's `placedAt` (a Guardian placed
 * before tracking existed counts as placed since 0) and, once lifted, from
 * `boostHistory` — see `syncGuardianPlacements`. Copies of the same Guardian
 * merge rather than stack.
 * Pass `only` to keep just one Guardian's windows (for attribution); crop timing
 * takes them all.
 */
export const getSunshowerGuardianWindows = (
  game: GameState,
  only?: SeasonGuardianName,
): BoostWindow[] =>
  mergeWindows(
    getSunshowerWindows(game).flatMap((sunshower) => {
      const guardian = getSeasonGuardian(sunshower.from);
      if (!guardian || (only && guardian !== only)) return [];

      return getGuardianPlacedPeriods(game, guardian)
        .map((period) => ({
          from: Math.max(period.from, sunshower.from),
          to: Math.min(period.to, sunshower.to),
          speed: CROP_PLOT_BOOST_SPEED.sunshowerGuardian,
        }))
        .filter((window) => window.to > window.from);
    }),
  );

/**
 * Merge the Super Totem & Time Warp Totem windows for ONE activity into a single
 * same-speed set. The two totems are the SAME boost for a given activity and
 * explicitly do NOT stack with each other, so their windows coalesce (overlaps
 * merge instead of multiplying). Both must share `speed` within an activity
 * (crops, trees & mines: 2×); an activity where the two totems had DIFFERENT
 * speeds could not use this helper — unequal speeds would multiply rather than
 * pick the higher.
 */
export const getMergedTotemWindows = (
  game: GameState,
  speed: number,
): BoostWindow[] =>
  mergeWindows([
    ...getBoostWindows({ game, name: "Super Totem", speed }),
    ...getBoostWindows({ game, name: "Time Warp Totem", speed }),
  ]);

/** `windows` with the time any of `blockers` covers cut out. */
export const withoutWindows = <T extends { from: number; to: number }>(
  windows: T[],
  blockers: { from: number; to: number }[],
): T[] =>
  blockers.reduce(
    (pieces, blocker) =>
      pieces.flatMap((piece) =>
        [
          { ...piece, to: Math.min(piece.to, blocker.from) },
          { ...piece, from: Math.max(piece.from, blocker.to) },
        ].filter((part) => part.to > part.from),
      ),
    windows,
  );

/**
 * The windowed speed boosts that apply to (plot) crop growth. Each is its own
 * window so overlapping boosts stack multiplicatively (Sparrow 1.35 × Harvest
 * 1.35 = 1.8225×); placements of the same boost are merged within
 * `getBoostWindows`.
 */
export const getCropPlotBoostWindows = (
  game: GameState,
  now?: number,
): BoostWindow[] => {
  const weather = getWeatherSunShowerWindows(game);
  // A calendar Sun Shower record (and its Guardian's) only counts where no
  // weather Sun Shower runs, so one left from before the Weather flag never
  // multiplies with it. Every weather Sun Shower blocks it, even one before
  // the lookback; only the weather windows returned are cut there.
  const sunShower = [
    ...withoutWindows(
      [...getSunshowerWindows(game), ...getSunshowerGuardianWindows(game)],
      weather,
    ),
    ...withinWeatherLookback(weather, now),
  ];

  return [
    ...getBoostWindows({
      game,
      name: "Sparrow Shrine",
      speed: CROP_PLOT_BOOST_SPEED["Sparrow Shrine"],
    }),
    ...getBoostWindows({
      game,
      name: "Harvest Hourglass",
      speed: CROP_PLOT_BOOST_SPEED["Harvest Hourglass"],
    }),
    ...getMergedTotemWindows(game, CROP_PLOT_BOOST_SPEED["Super Totem"]),
    ...getPowerHourWindows(game),
    ...sunShower,
    ...getWeatherFloodWindows(game, now),
    ...getCodexBuffWindows(game),
  ];
};

/**
 * The windowed speed boosts that apply to tree (wood) recovery. Each is its own
 * window so overlapping boosts stack multiplicatively; the two totems merge so
 * they don't stack with each other (both 2×). Mirrors `getCropPlotBoostWindows`
 * for the trees activity.
 */
export const getTreeBoostWindows = (
  game: GameState,
  now?: number,
): BoostWindow[] => [
  ...getMergedTotemWindows(game, TREE_BOOST_SPEED["Super Totem"]),
  ...getBoostWindows({
    game,
    name: "Timber Hourglass",
    speed: TREE_BOOST_SPEED["Timber Hourglass"],
  }),
  ...getBoostWindows({
    game,
    name: "Badger Shrine",
    speed: TREE_BOOST_SPEED["Badger Shrine"],
  }),
  ...getWeatherFloodWindows(game, now),
  ...getCodexBuffWindows(game),
];

/**
 * The windowed speed boosts that apply to (patch) fruit growth & replenishment.
 * Each is its own window so overlapping boosts stack multiplicatively (Orchard
 * 1.35 × Toucan 1.35 = 1.8225×); the two totems merge so they don't stack (both
 * 2×). Mirrors `getTreeBoostWindows` for the fruit activity. This is assembled
 * for PATCH fruit only — greenhouse fruit uses `getGreenhouseBoostWindows`.
 */
export const getFruitBoostWindows = (
  game: GameState,
  now?: number,
): BoostWindow[] => [
  ...getMergedTotemWindows(game, FRUIT_BOOST_SPEED["Super Totem"]),
  ...getBoostWindows({
    game,
    name: "Orchard Hourglass",
    speed: FRUIT_BOOST_SPEED["Orchard Hourglass"],
  }),
  ...getBoostWindows({
    game,
    name: "Toucan Shrine",
    speed: FRUIT_BOOST_SPEED["Toucan Shrine"],
  }),
  ...getWeatherFloodWindows(game, now),
  ...getCodexBuffWindows(game),
];

/**
 * The windowed speed boosts that apply to flower growth. Each is its own window
 * so overlapping boosts stack multiplicatively (Blossom 1.35 × Moth 1.35 =
 * 1.8225×). Unlike other activities there are NO totems here — Super/Time Warp
 * Totem are not applied to flowers (their descriptions exclude flowers) — and no
 * fertiliser. Only Moth Shrine's grow-TIME half is windowed; its +1-flower yield
 * stays baked in getFlowerAmount. Mirrors `getFruitBoostWindows` for flowers.
 */
export const getFlowerBoostWindows = (
  game: GameState,
  now?: number,
): BoostWindow[] => [
  ...getBoostWindows({
    game,
    name: "Blossom Hourglass",
    speed: FLOWER_BOOST_SPEED["Blossom Hourglass"],
  }),
  ...getBoostWindows({
    game,
    name: "Moth Shrine",
    speed: FLOWER_BOOST_SPEED["Moth Shrine"],
  }),
  ...getWeatherFloodWindows(game, now),
  ...getCodexBuffWindows(game),
];

/**
 * The windowed speed boosts that apply to an oil reserve's recovery. Oil's only
 * temporary boost is the Stag Shrine (no totems — mirrors flowers). Only its
 * recovery-TIME half is windowed; the +15 bonus-oil yield stays baked in
 * getOilDropAmount. Empty set (no Stag Shrine) makes `computeReadyAt` reduce to
 * `drilledAt + baseDurationMs`.
 */
export const getOilBoostWindows = (
  game: GameState,
  now?: number,
): BoostWindow[] => [
  ...getBoostWindows({
    game,
    name: "Stag Shrine",
    speed: OIL_BOOST_SPEED["Stag Shrine"],
  }),
  ...getWeatherFloodWindows(game, now),
  ...getCodexBuffWindows(game),
];

/**
 * The windowed speed boosts that apply to an animal's sleep. At most one shrine
 * covers an animal (Chickens → Bantam, Cows/Sheep → Collie, Pigs none), and no
 * totems apply. Only the sleep-TIME half is windowed; the shrines' ×0.95
 * feed-cost half stays baked. Empty set (no boost) makes `computeReadyAt`
 * reduce to `asleepAt + baseDurationMs`.
 */
export const getAnimalBoostWindows = (
  game: GameState,
  animalType: AnimalType,
): BoostWindow[] => {
  const name = ANIMAL_SLEEP_SHRINE[animalType];

  return [
    ...(name
      ? getBoostWindows({ game, name, speed: ANIMAL_BOOST_SPEED[name] })
      : []),
    ...getCodexBuffWindows(game),
  ];
};

/**
 * The windowed speed boosts that apply to cooking a recipe. Each is its own window
 * so overlapping boosts stack multiplicatively (Gourmet 2 × Legendary 2 × Boar 1.25
 * = 5×); the two totems merge so they don't stack with each other (both 2×). Unlike
 * every other activity these windows are consumed by a QUEUE — see
 * `getCookingQueueReadyAts`, which chains each recipe off the previous one's derived
 * ready time so a boost accelerates the whole queue, not just the head.
 */
export const getCookingBoostWindows = (game: GameState): BoostWindow[] => [
  ...getMergedTotemWindows(game, COOKING_BOOST_SPEED["Super Totem"]),
  ...getBoostWindows({
    game,
    name: "Gourmet Hourglass",
    speed: COOKING_BOOST_SPEED["Gourmet Hourglass"],
  }),
  ...getBoostWindows({
    game,
    name: "Legendary Shrine",
    speed: COOKING_BOOST_SPEED["Legendary Shrine"],
  }),
  ...getBoostWindows({
    game,
    name: "Boar Shrine",
    speed: COOKING_BOOST_SPEED["Boar Shrine"],
  }),
  ...getCodexBuffWindows(game),
];

/**
 * The windowed speed boosts that apply to a Crafting Box craft. Each is its own
 * window so overlapping boosts stack multiplicatively (totem 2 × Fox 1.35 = 2.7×);
 * the two totems merge so they don't stack with each other (both 2×).
 *
 * Like cooking, these windows are consumed by a QUEUE — see
 * `getCraftingQueueReadyAts`. Unlike cooking, a chained craft follows when the BOX
 * next frees up rather than the previous entry's ready time, because a Fox Shrine
 * instant proc sits in the queue without ever occupying the box.
 */
export const getCraftingBoostWindows = (game: GameState): BoostWindow[] => [
  ...getMergedTotemWindows(game, CRAFTING_BOOST_SPEED["Super Totem"]),
  ...getBoostWindows({
    game,
    name: "Fox Shrine",
    speed: CRAFTING_BOOST_SPEED["Fox Shrine"],
  }),
  ...getCodexBuffWindows(game),
];

/**
 * The windowed speed boost that applies to crop machine growth — the Tortoise
 * Shrine and the Codex buff (no totems, no hourglasses). Empty set (neither) makes
 * `computeReadyAt` reduce to `start + baseDurationMs`. Like cooking, these
 * windows are consumed by a QUEUE — see `resolveCropMachine` in
 * `cropMachineReadiness.ts`, which additionally threads the machine's oil
 * through the chain (fuel burns by the wall clock while a window accelerates
 * the work, so a boost makes packs both faster and cheaper in oil).
 */
export const getCropMachineBoostWindows = (game: GameState): BoostWindow[] => [
  ...getBoostWindows({
    game,
    name: "Tortoise Shrine",
    speed: CROP_MACHINE_BOOST_SPEED["Tortoise Shrine"],
  }),
  ...getCodexBuffWindows(game),
];

/**
 * The Turbofruit Mix fertiliser's speed window for a fruit patch. Unlike the
 * collectible boosts it is per-PATCH and never expires on a timer: it's a 1.25×
 * speed active from when the fertiliser was applied (`fertilisedAt`) until the
 * fruit runs out of harvests, so the window is open-ended. Returns [] when the
 * patch has no Turbofruit Mix. Assembled separately from `getFruitBoostWindows`
 * (which is game-global) and unioned in by `getFruitReadyAt` and the patch UI.
 */
export const getTurbofruitMixWindows = (
  fertiliser?: FruitFertiliser,
): BoostWindow[] => {
  // Guard fertilisedAt too: the type requires it, but defend against malformed
  // persisted state producing a `from: undefined` window.
  if (
    fertiliser?.name !== "Turbofruit Mix" ||
    fertiliser.fertilisedAt === undefined
  ) {
    return [];
  }
  return [
    {
      from: fertiliser.fertilisedAt,
      // Open-ended: active for the fruit's whole remaining life. A far-future
      // bound (not Infinity, to keep the segment maths finite) — the fruit is
      // always ready long before this.
      to: Number.MAX_SAFE_INTEGER,
      speed: FRUIT_BOOST_SPEED["Turbofruit Mix"],
    },
  ];
};

/**
 * The crop-plot fertiliser speed windows (Rapid Root, Sproutroot Surprise). Like
 * Turbofruit Mix for fruit, these are per-CROP and never expire on a timer: a 2×
 * speed active from when the fertiliser was applied (`fertilisedAt`) until the
 * crop is harvested, so the window is open-ended. Returns [] when the plot has no
 * speed fertiliser. Sproutroot Surprise's +0.2 yield is separate (baked in
 * getCropYieldAmount) — only its grow-TIME half is windowed here. Assembled
 * separately from `getCropPlotBoostWindows` (game-global) and unioned in by
 * `getCropReadyAt` and the plot UI.
 */
export const getCropFertiliserWindows = (
  fertiliser?: CropFertiliser,
): BoostWindow[] => {
  // Guard fertilisedAt too: the type requires it, but defend against malformed
  // persisted state producing a `from: undefined` window.
  if (
    (fertiliser?.name !== "Rapid Root" &&
      fertiliser?.name !== "Sproutroot Surprise") ||
    fertiliser.fertilisedAt === undefined
  ) {
    return [];
  }
  return [
    {
      from: fertiliser.fertilisedAt,
      // Open-ended: active for the crop's whole remaining grow. A far-future
      // bound (not Infinity, to keep the segment maths finite) — the crop is
      // always ready long before this.
      to: Number.MAX_SAFE_INTEGER,
      speed: CROP_PLOT_BOOST_SPEED[fertiliser.name],
    },
  ];
};

/**
 * The Greenhouse Glow fertiliser's speed window for a greenhouse pot. Like
 * Turbofruit Mix / Rapid Root it is per-POT and never expires on a timer: a
 * 1.25× speed active from when the fertiliser was applied (`fertilisedAt`)
 * until the plant is harvested (harvest deletes the pot's fertiliser), so the
 * window is open-ended. Fertilise-then-plant needs no special case — the window
 * already covers the whole grow. Returns [] when the pot has no Greenhouse Glow
 * (Greenhouse Goodie is a YIELD compost — no window). Assembled separately from
 * `getGreenhouseBoostWindows` (which is game-global) and unioned in by
 * `getGreenhouseReadyAt` and the pot UI.
 */
export const getGreenhouseGlowWindows = (
  fertiliser?: GreenhouseFertiliser,
): BoostWindow[] => {
  // Guard fertilisedAt too: the type requires it, but defend against malformed
  // persisted state producing a `from: undefined` window.
  if (
    fertiliser?.name !== "Greenhouse Glow" ||
    fertiliser.fertilisedAt === undefined
  ) {
    return [];
  }
  return [
    {
      from: fertiliser.fertilisedAt,
      // Open-ended: active for the plant's whole remaining grow. A far-future
      // bound (not Infinity, to keep the segment maths finite) — the plant is
      // always ready long before this.
      to: Number.MAX_SAFE_INTEGER,
      speed: GREENHOUSE_BOOST_SPEED["Greenhouse Glow"],
    },
  ];
};

/**
 * The windowed speed boosts that apply to a greenhouse pot's growth, by plant.
 * Coverage differs per plant, keyed by the activity each hourglass covers: the
 * greenhouse CROPS (Rice, Olive) get Harvest Hourglass (their legacy baked
 * discount came via `getCropTime`) and the greenhouse FRUIT (Grape) gets
 * Orchard Hourglass — a windowed-model ADDITION; the legacy baked path never
 * applied it to greenhouse fruit. The two totems merge so they don't stack
 * (both 2×); Tortoise Shrine applies to every plant. Mirrors
 * `getMineBoostWindows`' per-resource switch. The per-pot Greenhouse Glow
 * fertiliser window is assembled separately (`getGreenhouseGlowWindows`) and
 * unioned in by `getGreenhouseReadyAt` and the pot UI.
 */
export const getGreenhouseBoostWindows = (
  game: GameState,
  plant: GreenHouseCropName | GreenHouseFruitName,
): BoostWindow[] => {
  const shared = [
    ...getMergedTotemWindows(game, GREENHOUSE_BOOST_SPEED["Super Totem"]),
    ...getBoostWindows({
      game,
      name: "Tortoise Shrine",
      speed: GREENHOUSE_BOOST_SPEED["Tortoise Shrine"],
    }),
  ];

  switch (plant) {
    case "Rice":
    case "Olive":
      return [
        ...shared,
        ...getBoostWindows({
          game,
          name: "Harvest Hourglass",
          speed: GREENHOUSE_BOOST_SPEED["Harvest Hourglass"],
        }),
        ...getCodexBuffWindows(game),
      ];
    case "Grape":
      return [
        ...shared,
        ...getBoostWindows({
          game,
          name: "Orchard Hourglass",
          speed: GREENHOUSE_BOOST_SPEED["Orchard Hourglass"],
        }),
        ...getCodexBuffWindows(game),
      ];
  }
};

/**
 * The windowed speed boosts that apply to a rock's recovery, by resource family.
 * Coverage differs per resource: stone gets Badger Shrine (not Mole), iron & gold
 * get Mole Shrine (not Badger), crimstone gets Mole Shrine only, and sunstone has
 * no temporary recovery boost. Every rock but the Ascension Crystal (which has no
 * timer) is slowed by an unprotected weather Flood; an empty set makes
 * `computeReadyAt` reduce to `minedAt + baseDurationMs`. The two totems
 * merge so they don't stack (both 2×); Ore Hourglass applies to stone/iron/gold.
 * Tier-2/3 rock names (e.g. Fused Stone, Prime Gold) map to their base family.
 * Mirrors `getTreeBoostWindows` for the mines activity.
 */
export const getMineBoostWindows = (
  game: GameState,
  rockName: RockName,
  now?: number,
): BoostWindow[] =>
  rockName === "Ascension Crystal"
    ? []
    : [
        ...getRockBoostWindows(game, rockName),
        ...getWeatherFloodWindows(game, now),
        // Sunstone never gets a recovery boost
        ...(rockName === "Sunstone Rock" ? [] : getCodexBuffWindows(game)),
      ];

const getRockBoostWindows = (
  game: GameState,
  rockName: Exclude<RockName, "Ascension Crystal">,
): BoostWindow[] => {
  switch (rockName) {
    case "Stone Rock":
    case "Fused Stone Rock":
    case "Reinforced Stone Rock":
      return [
        ...getMergedTotemWindows(game, MINE_BOOST_SPEED["Super Totem"]),
        ...getBoostWindows({
          game,
          name: "Ore Hourglass",
          speed: MINE_BOOST_SPEED["Ore Hourglass"],
        }),
        ...getBoostWindows({
          game,
          name: "Badger Shrine",
          speed: MINE_BOOST_SPEED["Badger Shrine"],
        }),
      ];
    case "Iron Rock":
    case "Refined Iron Rock":
    case "Tempered Iron Rock":
    case "Gold Rock":
    case "Pure Gold Rock":
    case "Prime Gold Rock":
      return [
        ...getMergedTotemWindows(game, MINE_BOOST_SPEED["Super Totem"]),
        ...getBoostWindows({
          game,
          name: "Ore Hourglass",
          speed: MINE_BOOST_SPEED["Ore Hourglass"],
        }),
        ...getBoostWindows({
          game,
          name: "Mole Shrine",
          speed: MINE_BOOST_SPEED["Mole Shrine"],
        }),
      ];
    case "Crimstone Rock":
      return getBoostWindows({
        game,
        name: "Mole Shrine",
        speed: MINE_BOOST_SPEED["Mole Shrine"],
      });
    case "Sunstone Rock":
      return [];
  }
};

/**
 * Build the active windows for a single temporary collectible. Each LIVE placement
 * yields `[createdAt, min(expiry, removedAt)]` — where the expiry includes any
 * paid extension banked on the placement; FINALISED intervals
 * recorded in `game.boostHistory` (when the booster was burned or renewed) are
 * unioned in so the boost's contribution survives the placed record being deleted
 * or its `createdAt` reset. All windows take the given speed; overlapping ones for
 * the same boost are merged (a player cannot stack a boost with itself).
 */
export function getBoostWindows({
  game,
  name,
  speed,
}: {
  game: GameState;
  name: TemporaryCollectibleName;
  speed: number;
}): BoostWindow[] {
  const live = getCollectiblesAcrossLocations(game, name)
    .filter(
      (
        placed,
      ): placed is Omit<PlacedItem, "createdAt"> & { createdAt: number } =>
        placed.createdAt !== undefined,
    )
    .map((placed) => {
      const from = placed.createdAt;
      const expiry = getCollectibleExpiry({ name, collectible: placed });
      const to =
        placed.removedAt !== undefined
          ? Math.min(expiry, placed.removedAt)
          : expiry;
      return { from, to, speed };
    });

  const history = (game.boostHistory?.[name] ?? []).map((window) => ({
    from: window.from,
    to: window.to,
    speed,
  }));

  return mergeWindows([...live, ...history].filter((w) => w.to > w.from));
}

/** Finalised boost windows older than this (relative to now) can't affect any
 *  in-progress timer, so they're pruned from `boostHistory`. */
const MAX_BOOST_HISTORY_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Every cooking building: each keeps a queue that chains through the windows. */
const COOKING_BUILDINGS = getKeys({
  "Fire Pit": true,
  Kitchen: true,
  Bakery: true,
  Deli: true,
  "Smoothie Shack": true,
} satisfies Record<CookingBuildingName, true>);

/**
 * The earliest instant a cooking queue still re-derives from the windows, or
 * undefined once nothing in it can change.
 *
 * Unlike a crop or a rock, a chained recipe has no start of its own: its start
 * IS the derived ready time of the recipe ahead (see
 * `resolveCookingQueueTimings`). So a window in the head's first hours still
 * decides when the LAST recipe is ready, and an uncollected chain of four 48h
 * recipes outlives `MAX_BOOST_HISTORY_AGE_MS`. A lifted building with no oil
 * ledger is worse: it banks the work it did before the lift only when it is
 * placed again, through the windows, however long it sat in the inventory.
 *
 * Walking the chain with every window ignored gives both answers at once. The
 * windowed recipes' starts come out no earlier than their real ones, except
 * for the first recipe of each chain, whose start is exact (its own anchor, or
 * a legacy predecessor's fixed ready time) — so the earliest start found is
 * the earliest any recipe really has. And losing windows (or oil) only ever
 * makes a recipe later, so the latest unboosted end bounds every ready time.
 * That is the latest over the whole walk, not the last recipe's: a recipe
 * cooked on an idle building is anchored after the one ahead was ready, so it
 * can end before that one's unboosted end. Once the latest has passed — by
 * now, or by the lift for a lifted building — no window can change anything,
 * and an uncollected dish pins nothing.
 *
 * Except its oil: a recipe queued before the work burn (`oilBoost` without
 * `oilRate`) burns oil per REAL day until it is ready, so how much it burned
 * hangs on the windows even once it is done. It holds history until a settle
 * writes that burn down and pins the recipe (zero work), which drops it from
 * this walk. A work burn needs no such hold: it costs the same oil however
 * fast the recipe cooks.
 */
function getCookingQueueAnchor(
  building: PlacedItem,
  now: number,
): number | undefined {
  let earliest: number | undefined;
  let previousEnd: number | undefined;
  let latestEnd: number | undefined;
  let burnsOilByTheClock = false;

  for (const recipe of building.crafting ?? []) {
    const { baseDurationMs } = recipe;
    const startedAt = recipe.startedAt ?? previousEnd;

    if (baseDurationMs === undefined || startedAt === undefined) {
      previousEnd = recipe.readyAt;
      continue;
    }

    if (
      baseDurationMs > 0 &&
      (earliest === undefined || startedAt < earliest)
    ) {
      earliest = startedAt;
    }
    if (
      baseDurationMs > 0 &&
      building.oilSettledAt !== undefined &&
      recipe.oilBoost !== undefined &&
      recipe.oilRate === undefined
    ) {
      burnsOilByTheClock = true;
    }
    previousEnd = startedAt + baseDurationMs;
    if (latestEnd === undefined || previousEnd > latestEnd) {
      latestEnd = previousEnd;
    }
  }

  const doneBy =
    !building.coordinates && building.removedAt !== undefined
      ? building.removedAt
      : now;
  if (burnsOilByTheClock) return earliest;
  if (latestEnd === undefined || latestEnd <= doneBy) return undefined;

  return earliest;
}

/**
 * The earliest instant any windowed ledger still needs boost history for.
 *
 * Almost every windowed node runs to completion on its own schedule, within
 * `MAX_BOOST_HISTORY_AGE_MS`. Two don't:
 *
 * A windowed crop machine banks work FORWARD from `oilSettledAt`, re-deriving
 * it from the windows each time, so every window ending after that anchor is
 * still load-bearing. The anchor only advances when a crop-machine event
 * settles the machine, while the prune below runs on any event, so a machine
 * left untouched longer than `MAX_BOOST_HISTORY_AGE_MS` would otherwise lose
 * windows it still depends on. Its packs can stall on an empty tank
 * indefinitely, so its anchor can be arbitrarily old. Only a machine with a
 * pack still carrying `baseDurationMs` re-derives work from the windows:
 * finished packs keep a fixed `readyAt`, so an idle machine pins nothing.
 *
 * A cooking queue chains every recipe off the head's start (see
 * `getCookingQueueAnchor`). It only reads the cooking boosts, so it only holds
 * back their history (`readsCooking`): a building can sit lifted for months,
 * and an Ore Hourglass or a Sunshower can't change a recipe.
 */
function getEarliestLedgerAnchor(
  game: GameState,
  readsCooking: boolean,
  now: number,
): number | undefined {
  let earliest: number | undefined;
  const pin = (anchor: number | undefined) => {
    if (anchor === undefined) return;
    if (earliest === undefined || anchor < earliest) earliest = anchor;
  };

  for (const machine of game.buildings?.["Crop Machine"] ?? []) {
    if (!machine.queue?.some((pack) => pack.baseDurationMs !== undefined)) {
      continue;
    }
    pin(machine.oilSettledAt);
  }

  if (readsCooking) {
    for (const name of COOKING_BUILDINGS) {
      for (const building of game.buildings?.[name] ?? []) {
        pin(getCookingQueueAnchor(building, now));
      }
    }
  }

  return earliest;
}

/**
 * Record a finalised active window for a temporary boost collectible — or a
 * sunshower, a season Guardian's placed period or a replaced Power Hour (see
 * `syncGuardianPlacements`, `applyBuff`) — into `game.boostHistory` so its contribution survives its source going
 * away. Mutates `game` in place (immer-draft friendly). Recorded for ALL
 * temporary collectibles — most have a time effect that will be windowed
 * eventually, so this is future-proof; entries for boosts no window engine reads
 * are inert and pruned. No-op for empty/zero-length windows. Prunes stale
 * intervals as it appends.
 */
export function appendBoostHistory(
  game: GameState,
  name:
    | TemporaryCollectibleName
    | SeasonGuardianName
    | WeatherItemName
    | "Sunshower"
    | "Power hour",
  window: BoostHistoryWindow,
  now: number,
): void {
  if (window.to <= window.from) return;

  if (!game.boostHistory) game.boostHistory = {};

  // Never prune below a ledger anchor that still reads this history — losing
  // such a window would silently un-do growth a machine already completed.
  const anchor = getEarliestLedgerAnchor(
    game,
    name in COOKING_BOOST_SPEED,
    now,
  );
  const horizon = Math.min(
    now - MAX_BOOST_HISTORY_AGE_MS,
    anchor ?? Number.POSITIVE_INFINITY,
  );

  const kept = (game.boostHistory[name] ?? []).filter((w) => w.to >= horizon);
  kept.push({ from: window.from, to: window.to });
  game.boostHistory[name] = kept;
}

/**
 * Field comparator for a set of boost windows, so a `useSelector` that recomputes
 * them from full game state skips re-renders without allocating JSON strings on
 * every service update. Windows are produced in a stable order per activity, so an
 * index-wise comparison is sufficient.
 */
export const areBoostWindowsEqual = (
  a: BoostWindow[],
  b: BoostWindow[],
): boolean =>
  a.length === b.length &&
  a.every((window, index) => {
    const other = b[index];
    return (
      other !== undefined &&
      window.from === other.from &&
      window.to === other.to &&
      window.speed === other.speed
    );
  });

/** Merge overlapping/touching same-speed windows into disjoint intervals. */
function mergeWindows(windows: BoostWindow[]): BoostWindow[] {
  if (windows.length <= 1) return windows;

  const sorted = [...windows].sort((a, b) => a.from - b.from);
  const merged: BoostWindow[] = [{ ...sorted[0] }];

  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    const current = sorted[i];
    // Only coalesce windows of the same speed; differing speeds must stay
    // separate so overlaps multiply (handled later in buildSegments).
    if (current.speed === last.speed && current.from <= last.to) {
      last.to = Math.max(last.to, current.to);
    } else {
      merged.push({ ...current });
    }
  }

  return merged;
}

/**
 * Split `[startedAt, lastBoundary]` into contiguous segments, each tagged with
 * the effective speed over that segment (product of covering windows, or 1 in
 * gaps). Work past the final boundary always accrues at 1×.
 */
function buildSegments({
  startedAt,
  windows,
}: {
  startedAt: number;
  windows: BoostWindow[];
}): BoostWindow[] {
  const clipped = windows
    .map((window) => ({
      from: Math.max(window.from, startedAt),
      to: window.to,
      speed: window.speed,
    }))
    .filter((window) => window.to > window.from);

  if (clipped.length === 0) return [];

  const boundaries = [
    ...new Set<number>([
      startedAt,
      ...clipped.flatMap((window) => [window.from, window.to]),
    ]),
  ].sort((a, b) => a - b);

  const segments: BoostWindow[] = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const from = boundaries[i];
    const to = boundaries[i + 1];
    const mid = (from + to) / 2;
    const speed = clipped.reduce(
      (acc, window) =>
        window.from <= mid && mid < window.to ? acc * window.speed : acc,
      1,
    );
    segments.push({ from, to, speed });
  }

  return segments;
}

/**
 * The instant at which accrued work reaches `baseDurationMs` given the boost
 * windows. With no windows this is simply `startedAt + baseDurationMs`.
 */
export function computeReadyAt({
  startedAt,
  baseDurationMs,
  windows,
}: {
  startedAt: number;
  baseDurationMs: number;
  windows: BoostWindow[];
}): number {
  if (baseDurationMs <= 0) return startedAt;

  const segments = buildSegments({ startedAt, windows });

  let accumulated = 0;
  for (const segment of segments) {
    const segmentWork = (segment.to - segment.from) * segment.speed;
    if (accumulated + segmentWork >= baseDurationMs) {
      return segment.from + (baseDurationMs - accumulated) / segment.speed;
    }
    accumulated += segmentWork;
  }

  // Tail beyond the final boundary runs at 1× speed.
  const tailStart = segments.length
    ? segments[segments.length - 1].to
    : startedAt;
  return tailStart + (baseDurationMs - accumulated);
}

/**
 * The effective speed at instant `at`: the product of every window covering it
 * (1 when none do). UI uses this to size its tick interval (`1000 / speed`) so
 * the displayed countdown ticks down by ~1s per visual tick while boosted,
 * rather than jumping by `speed` every real second.
 */
export function getEffectiveSpeedAt({
  at,
  windows,
}: {
  at: number;
  windows: BoostWindow[];
}): number {
  return windows.reduce(
    (speed, window) =>
      window.from <= at && at < window.to ? speed * window.speed : speed,
    1,
  );
}

/**
 * How much work (in base-duration ms) has accrued by `at`. Dual of
 * `computeReadyAt`: `workAccruedAt({ at: computeReadyAt(...) }) === baseDurationMs`.
 * Used by the UI so the countdown ticks at the boosted rate while a window is
 * active (and the progress bar fills correspondingly faster).
 */
export function workAccruedAt({
  startedAt,
  at,
  windows,
}: {
  startedAt: number;
  at: number;
  windows: BoostWindow[];
}): number {
  if (at <= startedAt) return 0;

  const segments = buildSegments({ startedAt, windows });

  let work = 0;
  for (const segment of segments) {
    if (at <= segment.from) return work;
    const end = Math.min(at, segment.to);
    work += (end - segment.from) * segment.speed;
    if (at <= segment.to) return work;
  }

  const tailStart = segments.length
    ? segments[segments.length - 1].to
    : startedAt;
  if (at > tailStart) work += at - tailStart;

  return work;
}

/**
 * "Pause" a resource-node timer across a landscaping lift and return the new
 * start timestamp the caller should write back to the node's phase field
 * (minedAt / choppedAt / plantedAt / harvestedAt).
 *
 * Banks the work accrued before removal against `windows` and shrinks
 * `baseDurationMs` in place (mutates `timer`), then resumes from `createdAt` — so
 * the lifted interval is excluded and boost credit earned before the lift is
 * neither lost nor re-applied over a different part of the windows. A timer with
 * no `baseDurationMs` starts from `rawBaseMs`.
 *
 * The caller owns which field is the start timestamp (and, for multi-phase fruit,
 * which phase is active), so it passes `startedAt` and writes the returned value
 * back to that same field. `trackProgress` additionally banks the accrued work
 * into `timer.boostedTime` for the growth bar — passed by the plot, fruit patch,
 * flower bed and greenhouse (placeBuilding) handlers; other nodes omit it. Shared
 * by every resource place handler to keep the bank/shrink logic in one place.
 */
export function pauseWindowedTimer({
  timer,
  startedAt,
  removedAt,
  createdAt,
  windows,
  rawBaseMs,
  trackProgress = false,
}: {
  timer: { baseDurationMs?: number; boostedTime?: number };
  startedAt: number;
  removedAt: number;
  createdAt: number;
  windows: BoostWindow[];
  /** The node's raw base duration, for a timer with no `baseDurationMs`. */
  rawBaseMs: number;
  trackProgress?: boolean;
}): number {
  const baseDurationMs = timer.baseDurationMs ?? rawBaseMs;
  const banked = Math.min(
    workAccruedAt({ startedAt, at: removedAt, windows }),
    baseDurationMs,
  );
  timer.baseDurationMs = baseDurationMs - banked;
  if (trackProgress) {
    timer.boostedTime = (timer.boostedTime ?? 0) + banked;
  }
  return createdAt;
}
