import Decimal from "decimal.js-light";

import type { BuffLabel } from "features/game/types";
import type { BoostName, GameState } from "features/game/types/game";
import type {
  ScheduledWeatherEvent,
  WeatherEventName,
} from "features/game/types/weather";
import {
  getUnprotectedThreat,
  getWindfallBonus,
  WINDFALL_BONUS,
  type WeatherEvents,
} from "features/game/lib/weatherItemCover";
import {
  FLOOD_SPEED,
  getGuardianPlacedPeriods,
  getSeasonGuardian,
  getWeatherSunShowerWindows,
  SUN_SHOWER_SPEED,
} from "features/game/lib/boostWindows";
import {
  GUARDIAN_BOOST,
  type SeasonGuardianName,
} from "features/game/lib/getActiveGuardian";
import {
  BEE_MIGRATION_HONEY,
  FLOOD_HONEY_FACTOR,
  getLureHoneyBonus,
  getWeatherHoneyBonus,
} from "features/game/lib/weatherHoney";
import type { LureTier } from "features/game/types/weatherItems";
import {
  getHeavyRainsCropYield,
  HEAVY_RAINS_CROP_YIELD,
} from "features/game/lib/weatherHeavyRains";
import { TORNADO_DISABLED_SHARE } from "features/game/lib/weatherTornado";
import { GREAT_FREEZE_PLOT_SHARE } from "features/game/lib/weatherGreatFreeze";
import { translate } from "lib/i18n/translate";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { SUNNYSIDE } from "assets/sunnyside";
import powerup from "assets/icons/level_up.png";

/** What an unprotected Insect Plague multiplies each crop harvest by. */
const INSECT_PLAGUE_YIELD = 0.5;

export type WeatherEventBoosts = {
  labels: BuffLabel[];
  /**
   * What the event does to this farm, in place of the event's own effect line,
   * when that line would mislead: a threat the farm is covered against, or
   * which way Heavy Rains goes.
   */
  description?: string;
  /** The season's Guardian, when it raises a positive event's boost. */
  guardian?: SeasonGuardianName;
};

const NONE: WeatherEventBoosts = { labels: [] };

const percent = (share: number) => new Decimal(share).mul(100).toNumber();

const findGuardian = (boostsUsed: BoostName[]) =>
  boostsUsed.find((name): name is SeasonGuardianName => name in GUARDIAN_BOOST);

const gain = (shortDescription: string): BuffLabel => ({
  shortDescription,
  labelType: "success",
  boostTypeIcon: powerup,
});

const loss = (shortDescription: string): BuffLabel => ({
  shortDescription,
  labelType: "danger",
});

type ThreatName = "flood" | "tornado" | "insectPlague" | "greatFreeze";

const PROTECTED: Record<ThreatName, TranslationKeys> = {
  flood: "weather.effects.protected.flood",
  tornado: "weather.effects.protected.tornado",
  insectPlague: "weather.effects.protected.insectPlague",
  greatFreeze: "weather.effects.protected.greatFreeze",
};

/** For a threat the farm is covered against: what stays safe, no labels. */
const covered = (name: ThreatName): WeatherEventBoosts => ({
  labels: [],
  description: translate(PROTECTED[name]),
});

/**
 * What `event` does to the farm, as boost labels: while it runs, what applies
 * now; before it starts, what would apply at its start with what is on the
 * farm now (the effect helpers read placed items and Guardians that way).
 * A covered threat gets no labels and a line saying what stays safe; Heavy
 * Rains says whether harvests are smaller, the same or bigger. Nothing once
 * it has ended.
 */
export const getWeatherEventBoosts = ({
  game,
  event,
  events,
  now,
}: {
  game: GameState;
  event: ScheduledWeatherEvent;
  events: WeatherEvents;
  now: number;
}): WeatherEventBoosts => {
  if (event.endAt <= now) return NONE;

  const at = Math.max(now, event.startAt);
  const threat = (name: ThreatName, label: string): WeatherEventBoosts =>
    getUnprotectedThreat({ game, name, events, now: at })
      ? { labels: [loss(label)] }
      : covered(name);

  switch (event.name) {
    case "flood":
      return getUnprotectedThreat({ game, name: "flood", events, now: at })
        ? {
            labels: [
              loss(
                translate("weather.boost.resourceSpeed", {
                  speed: FLOOD_SPEED,
                }),
              ),
              loss(
                translate("weather.boost.honeySpeed", {
                  speed: FLOOD_HONEY_FACTOR,
                }),
              ),
            ],
          }
        : covered("flood");

    case "tornado":
      return threat(
        "tornado",
        translate("weather.boost.buildingsDisabled", {
          percent: percent(TORNADO_DISABLED_SHARE),
        }),
      );

    case "insectPlague":
      return threat(
        "insectPlague",
        translate("weather.boost.cropYieldMultiplier", {
          multiplier: INSECT_PLAGUE_YIELD,
        }),
      );

    case "greatFreeze":
      return threat(
        "greatFreeze",
        translate("weather.boost.plotsFrozen", {
          percent: percent(GREAT_FREEZE_PLOT_SHARE),
        }),
      );

    case "heavyRains": {
      const { amount, boostsUsed } = getHeavyRainsCropYield({
        game,
        events,
        at,
      });
      if (amount > 0) {
        return {
          labels: [gain(translate("weather.boost.cropYield", { amount }))],
          description: translate("weather.effects.heavyRains.bigger"),
          guardian: findGuardian(boostsUsed),
        };
      }
      if (amount < 0) {
        return {
          labels: [
            loss(translate("weather.boost.cropYieldLoss", { amount: -amount })),
          ],
          description: translate("weather.effects.heavyRains.smaller"),
        };
      }
      return {
        labels: [],
        description: translate("weather.effects.heavyRains.same"),
      };
    }

    case "sunshower": {
      const window = getWeatherSunShowerWindows(game).find(
        (window) => window.from <= at && at < window.to,
      );
      if (!window) return NONE;

      const guardian = getSeasonGuardian(event.startAt);
      const blessed =
        !!guardian &&
        getGuardianPlacedPeriods(game, guardian).some(
          (period) => period.from <= at && at < period.to,
        );

      return {
        labels: [
          {
            shortDescription: translate("weather.boost.cropGrowthSpeed", {
              speed: window.speed,
            }),
            labelType: "info",
            boostTypeIcon: SUNNYSIDE.icons.stopwatch,
          },
        ],
        guardian: blessed ? guardian : undefined,
      };
    }

    case "beeMigration": {
      const { amount, boostsUsed } = getWeatherHoneyBonus({
        game,
        events,
        at,
      });
      return amount > 0
        ? {
            labels: [gain(translate("weather.boost.honeyRate", { amount }))],
            guardian: findGuardian(boostsUsed),
          }
        : NONE;
    }

    case "bountifulHarvest": {
      const { amount, guardian } = getWindfallBonus({
        game,
        name: "bountifulHarvest",
        events,
        now: at,
      });
      return amount > 0
        ? {
            labels: [
              gain(translate("weather.boost.cropYield", { amount })),
              gain(translate("weather.boost.fruitYield", { amount })),
            ],
            guardian,
          }
        : NONE;
    }

    case "fishFrenzy": {
      const { amount, guardian } = getWindfallBonus({
        game,
        name: "fishFrenzy",
        events,
        now: at,
      });
      return amount > 0
        ? {
            labels: [
              gain(
                translate("weather.boost.fishChance", {
                  chance: percent(amount),
                }),
              ),
            ],
            guardian,
          }
        : NONE;
    }
  }
};

/**
 * What `name` gives the farm with or without its item and the season's
 * Guardian, for the hints that say what placing one would change: Heavy
 * Rains' crop yield, the Sun Shower's growth speed, Bee Migration's honey
 * rate and a windfall's bonus (which has no item). Undefined for a threat,
 * which an item or the Guardian just covers. `lureTier` is the farm's
 * Wildflower Lure's (see `getLureTier`).
 */
export const getWeatherEventPayoff = ({
  name,
  item,
  guardian,
  lureTier = 1,
}: {
  name: WeatherEventName;
  item: boolean;
  guardian: boolean;
  lureTier?: LureTier;
}): number | undefined => {
  switch (name) {
    case "heavyRains":
      return item
        ? guardian
          ? HEAVY_RAINS_CROP_YIELD.itemBlessed
          : HEAVY_RAINS_CROP_YIELD.item
        : guardian
          ? HEAVY_RAINS_CROP_YIELD.eventBlessed
          : HEAVY_RAINS_CROP_YIELD.event;

    case "sunshower":
      return item && guardian
        ? SUN_SHOWER_SPEED.both
        : item || guardian
          ? SUN_SHOWER_SPEED.boosted
          : SUN_SHOWER_SPEED.base;

    case "beeMigration": {
      const amount = new Decimal(
        guardian ? BEE_MIGRATION_HONEY.eventBlessed : BEE_MIGRATION_HONEY.event,
      );
      return item
        ? amount
            .add(getLureHoneyBonus({ tier: lureTier, blessed: guardian }))
            .toNumber()
        : amount.toNumber();
    }

    case "bountifulHarvest":
    case "fishFrenzy":
      return guardian ? WINDFALL_BONUS[name] * 2 : WINDFALL_BONUS[name];

    default:
      return undefined;
  }
};

/**
 * What placing the item or the Guardian (`add`) adds on top of what's out, so
 * a hint's number adds to the event's label: e.g. +0.1 Crop Yield for the
 * Guardian during Heavy Rains with the Insulation out (+0.2 → +0.3).
 */
export const getWeatherEventGain = ({
  name,
  item,
  guardian,
  add,
  lureTier = 1,
}: {
  name: WeatherEventName;
  item: boolean;
  guardian: boolean;
  add: "item" | "guardian";
  lureTier?: LureTier;
}): number | undefined => {
  const current = getWeatherEventPayoff({ name, item, guardian, lureTier });
  const next = getWeatherEventPayoff({
    name,
    item: item || add === "item",
    guardian: guardian || add === "guardian",
    lureTier,
  });
  if (current === undefined || next === undefined) return undefined;

  return new Decimal(next).sub(current).toNumber();
};
