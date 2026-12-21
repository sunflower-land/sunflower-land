import Decimal from "decimal.js-light";
import type { BoostName, GameState } from "../types/game";
import { isOneDayWeather } from "../types/weather";
import { hasTimeBasedFeatureAccess } from "lib/flags";
import {
  getWeatherItemCoverWindows,
  type WeatherEvents,
  WEATHER_LOOKAHEAD_MS,
} from "./weatherItemCover";
import {
  getGuardianPlacedPeriods,
  getSeasonGuardian,
  getWeatherFloodWindows,
} from "./boostWindows";
import { getLureTier, type LureTier } from "../types/weatherItems";

type Game = GameState;
type Period = { from: number; to: number };

/**
 * What Bee Migration adds to the honey rate. The season's Guardian, while
 * placed, raises it ("Blessed").
 */
const BEE_MIGRATION_HONEY = {
  event: 0.5,
  eventBlessed: 1,
} as const;

/** Before ONE_DAY_WEATHER_FROM. Delete once nothing reads those events. */
const MULTI_DAY_BEE_MIGRATION_HONEY = {
  event: 0.2,
  eventBlessed: 0.3,
} as const;

/** The values of `game`'s Bee Migration starting at `startAt`. */
export const getBeeMigrationHoney = (startAt: number, game: GameState) =>
  isOneDayWeather(startAt, game)
    ? BEE_MIGRATION_HONEY
    : MULTI_DAY_BEE_MIGRATION_HONEY;

/** What the Wildflower Lure adds on top of Bee Migration, by its tier. */
export const LURE_HONEY: Record<LureTier, number> = {
  1: 1.25,
  2: 1.3,
  3: 1.4,
  4: 1.5,
};

/** The season's Guardian, while placed, raises the Lure's part this much. */
const LURE_GUARDIAN_MULTIPLIER = 2;

/** Before ONE_DAY_WEATHER_FROM. Delete once nothing reads those events. */
const MULTI_DAY_LURE_GUARDIAN_MULTIPLIER = 1.5;

/** What a Lure of `tier` adds during the Bee Migration starting at `startAt`. */
export const getLureHoneyBonus = ({
  tier,
  blessed,
  startAt,
  game,
}: {
  tier: LureTier;
  blessed: boolean;
  startAt: number;
  game: GameState;
}): number => {
  const multiplier = isOneDayWeather(startAt, game)
    ? LURE_GUARDIAN_MULTIPLIER
    : MULTI_DAY_LURE_GUARDIAN_MULTIPLIER;

  return new Decimal(LURE_HONEY[tier]).mul(blessed ? multiplier : 1).toNumber();
};

const covers = (periods: Period[], at: number) =>
  periods.some((period) => period.from <= at && at < period.to);

/**
 * The weather's addition to the honey rate at `at` (Weather flag): Bee
 * Migration's, plus the Lure's while it covers the event.
 */
export function getWeatherHoneyBonus({
  game,
  events,
  at,
}: {
  game: Game;
  events: WeatherEvents;
  at: number;
}): { amount: number; boostsUsed: BoostName[] } {
  if (!hasTimeBasedFeatureAccess({ featureName: "WEATHER", game, now: at })) {
    return { amount: 0, boostsUsed: [] };
  }

  const event = events.find(
    (event) =>
      event.name === "beeMigration" && event.startAt <= at && at < event.endAt,
  );
  // As in the boundaries: an event counts only if it started with Weather on.
  if (
    !event ||
    !hasTimeBasedFeatureAccess({
      featureName: "WEATHER",
      game,
      now: event.startAt,
    })
  ) {
    return { amount: 0, boostsUsed: [] };
  }

  const guardian = getSeasonGuardian(event.startAt);
  const blessed =
    !!guardian && covers(getGuardianPlacedPeriods(game, guardian), at);
  const lure = covers(
    getWeatherItemCoverWindows({ game, item: "Wildflower Lure", events }),
    at,
  );

  const honey = getBeeMigrationHoney(event.startAt, game);
  let amount = new Decimal(blessed ? honey.eventBlessed : honey.event);
  if (lure) {
    amount = amount.add(
      getLureHoneyBonus({
        tier: getLureTier(game),
        blessed,
        startAt: event.startAt,
        game,
      }),
    );
  }

  return {
    amount: amount.toNumber(),
    boostsUsed: [
      ...(blessed && guardian ? [guardian] : []),
      ...(lure ? (["Wildflower Lure"] as const) : []),
    ],
  };
}

/** What an unprotected Flood multiplies the whole honey rate by. */
export const FLOOD_HONEY_FACTOR = 0.5;

/**
 * What the weather multiplies the whole honey rate (base, permanent boosts
 * and any bonus) by at `at` (Weather flag): `FLOOD_HONEY_FACTOR` while a
 * Flood is unprotected, otherwise 1.
 */
export const getWeatherHoneyFactor = ({
  game,
  at,
}: {
  game: Game;
  at: number;
}): number =>
  covers(getWeatherFloodWindows(game), at) ? FLOOD_HONEY_FACTOR : 1;

/**
 * The times after `from` at which the weather's honey rate can change with
 * no player action: Bee Migration starting or ending, the Lure's cover and
 * the Guardian's placement starting or ending, and an unprotected Flood
 * starting or ending. Honey attachments are cut there, so each piece has one
 * rate.
 */
export function getWeatherHoneyBoundaries({
  game,
  events,
  from,
}: {
  game: Game;
  events: WeatherEvents;
  from: number;
}): number[] {
  // Only the events that start once the Weather flag is on for the farm.
  const liveEvents = events.filter(({ startAt }) =>
    hasTimeBasedFeatureAccess({
      featureName: "WEATHER",
      game,
      now: startAt,
    }),
  );
  const bees = liveEvents.filter((event) => event.name === "beeMigration");

  const periods: Period[] = [
    ...getWeatherFloodWindows(game),
    ...(bees.length === 0
      ? []
      : [
          ...bees.map(({ startAt, endAt }) => ({ from: startAt, to: endAt })),
          ...getWeatherItemCoverWindows({
            game,
            item: "Wildflower Lure",
            events: liveEvents,
          }),
          ...bees.flatMap((event) => {
            const guardian = getSeasonGuardian(event.startAt);
            return guardian ? getGuardianPlacedPeriods(game, guardian) : [];
          }),
        ]),
  ];

  const times = periods
    .flatMap(({ from, to }) => [from, to])
    // Only a week ahead: the client's forecast always has that much.
    .filter((at) => at > from && at < from + WEATHER_LOOKAHEAD_MS);

  return [...new Set(times)].sort((a, b) => a - b);
}
