import Decimal from "decimal.js-light";
import { getKeys } from "lib/object";
import type { GameState } from "features/game/types/game";
import {
  WEATHER_EVENTS,
  type ScheduledWeatherEvent,
} from "features/game/types/weather";
import {
  WEATHER_ITEM_EVENTS,
  type WeatherItemName,
} from "features/game/types/weatherItems";
import { LEGACY_WEATHER_ITEM_GARBAGE } from "features/game/types/garbage";
import { hasTimeBasedFeatureAccess } from "lib/flags";
import {
  getUnprotectedThreat,
  isCoveredByGuardian,
  type WeatherEvents,
} from "features/game/lib/weatherItemCover";
import { getChestItemCount } from "features/island/hud/components/inventory/utils/inventory";

/**
 * Farms that reach the desert from this moment get one weather item free,
 * claimed during any threat they face unprotected until they claim it.
 */
export const WEATHER_STARTER_FROM = new Date(
  "2026-12-04T00:00:00.000Z",
).getTime();

/**
 * Owns no weather item and never crafted one, counting the legacy items Garbo
 * swaps for new ones. Inventory counts placed copies too, and items already
 * swapped in.
 */
const isNewToWeatherItems = (game: GameState) =>
  [
    ...getKeys(WEATHER_ITEM_EVENTS),
    ...getKeys(LEGACY_WEATHER_ITEM_GARBAGE),
  ].every(
    (item) =>
      !(game.inventory[item] ?? new Decimal(0)).gte(1) &&
      !game.farmActivity?.[`${item} Crafted`],
  );

/**
 * The free weather item for the threat running at `now`, while the farm can
 * still claim one: on the desert, reached on or after WEATHER_STARTER_FROM,
 * with no free item claimed yet, new to weather items, and the threat not
 * already covered by the season's Guardian.
 */
export function getStarterWeatherItem({
  game,
  events,
  now,
}: {
  game: GameState;
  events: WeatherEvents;
  now: number;
}):
  | { item: WeatherItemName; event: Readonly<ScheduledWeatherEvent> }
  | undefined {
  if (!hasTimeBasedFeatureAccess({ featureName: "WEATHER", game, now }))
    return undefined;
  if (game.island.type !== "desert") return undefined;
  if ((game.island.upgradedAt ?? 0) < WEATHER_STARTER_FROM) return undefined;
  if (game.weather?.starterItem) return undefined;

  const event = events.find(
    ({ name, startAt, endAt }) =>
      WEATHER_EVENTS[name].kind === "threat" && startAt <= now && now < endAt,
  );
  if (!event || isCoveredByGuardian(game, event)) return undefined;

  const item = getKeys(WEATHER_ITEM_EVENTS).find(
    (item) => WEATHER_ITEM_EVENTS[item] === event.name,
  );
  if (!item) return undefined;

  if (!isNewToWeatherItems(game)) return undefined;

  return { item, event };
}

/**
 * The claimed free item while placing it would still help: the threat it was
 * claimed for is running, the farm isn't protected from it yet and the item
 * is in the chest. Placing it, or the threat ending, ends the step.
 */
export function getStarterItemToPlace({
  game,
  events,
  now,
}: {
  game: GameState;
  events: WeatherEvents;
  now: number;
}): WeatherItemName | undefined {
  const claimed = game.weather?.starterItem;
  if (!claimed) return undefined;

  const event = events.find(({ startAt }) => startAt === claimed.startAt);
  if (!event) return undefined;
  // A later threat of the same kind isn't the one it was claimed for
  const threat = getUnprotectedThreat({ game, name: event.name, events, now });
  if (threat?.startAt !== claimed.startAt) return undefined;

  if (getChestItemCount(game, claimed.item).lt(1)) return undefined;

  return claimed.item;
}
