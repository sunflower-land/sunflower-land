import Decimal from "decimal.js-light";

import type { BuffLabel } from "features/game/types";
import type { BoostRow } from "components/ui/layouts/BoostsDisplay";
import {
  FRENZIED_FISH_WEATHER_RANKS,
  getSkillLevel,
  SKILL_RANKS,
} from "features/game/types/bumpkinSkills";
import type { BoostName, GameState } from "features/game/types/game";
import {
  isOneDayWeather,
  type ScheduledWeatherEvent,
} from "features/game/types/weather";
import {
  getBaseWindfallBonus,
  getUnprotectedThreat,
  getWindfallBonus,
  type WeatherEvents,
} from "features/game/lib/weatherItemCover";
import {
  FLOOD_SPEED,
  getGuardianPlacedPeriods,
  getSeasonGuardian,
  getSunShowerSpeeds,
  getWeatherSunShowerWindows,
} from "features/game/lib/boostWindows";
import {
  GUARDIAN_BOOST,
  type SeasonGuardianName,
} from "features/game/lib/getActiveGuardian";
import {
  FLOOD_HONEY_FACTOR,
  getBeeMigrationHoney,
  getLureHoneyBonus,
  getWeatherHoneyBonus,
} from "features/game/lib/weatherHoney";
import type { LureTier } from "features/game/types/weatherItems";
import {
  getHeavyRainsCropYield,
  getHeavyRainsCropYields,
} from "features/game/lib/weatherHeavyRains";
import { TORNADO_DISABLED_SHARE } from "features/game/lib/weatherTornado";
import { GREAT_FREEZE_PLOT_SHARE } from "features/game/lib/weatherGreatFreeze";
import { translate } from "lib/i18n/translate";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { SUNNYSIDE } from "assets/sunnyside";
import powerup from "assets/icons/level_up.png";
import fishFrenzyIcon from "assets/icons/fish_frenzy.webp";

/** What an unprotected Insect Plague multiplies each crop harvest by. */
const INSECT_PLAGUE_YIELD = 0.5;

/**
 * A label's "Boosts applied" panel: where its number comes from. The rows are
 * in the label's own unit, so the base and the rows add up to the label.
 */
export type WeatherBoostBreakdown = {
  base: { value: string; icon?: string };
  rows: BoostRow[];
};

export type WeatherBoostLabel = BuffLabel & {
  breakdown?: WeatherBoostBreakdown;
};

export type WeatherEventBoosts = {
  labels: WeatherBoostLabel[];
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

const gain = (
  shortDescription: string,
  breakdown?: WeatherBoostBreakdown,
): WeatherBoostLabel => ({
  shortDescription,
  labelType: "success",
  boostTypeIcon: powerup,
  ...(breakdown ? { breakdown } : {}),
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

    // Their own line says it all.
    case "doubleDelivery":
    case "fullMoon":
      return NONE;

    case "fishFrenzy": {
      const { amount, guardian } = getWindfallBonus({
        game,
        name: "fishFrenzy",
        events,
        now: at,
      });
      if (amount <= 0) return NONE;

      const oneDay = isOneDayWeather(event.startAt, game);
      const base = getBaseWindfallBonus("fishFrenzy", event.startAt, game);
      const fromGuardian = new Decimal(amount).sub(base).toNumber();
      const rank = getSkillLevel(game.bumpkin.skills, "Frenzied Fish");

      if (!rank && oneDay) {
        return {
          labels: [
            gain(
              translate("weather.boost.fish", { amount }),
              guardian && {
                base: { value: `+${base}`, icon: fishFrenzyIcon },
                rows: [{ name: guardian, value: `+${fromGuardian}` }],
              },
            ),
          ],
          guardian,
        };
      }

      // Before the one-day events the frenzy on its own is a single roll, so
      // its chance says it exactly.
      if (!rank) {
        return {
          labels: [
            gain(
              translate("weather.boost.fishChance", {
                chance: percent(amount),
              }),
              guardian && {
                base: { value: `${percent(base)}%`, icon: fishFrenzyIcon },
                rows: [{ name: guardian, value: `+${percent(fromGuardian)}%` }],
              },
            ),
          ],
          guardian,
        };
      }

      // Frenzied Fish adds whole fish and a roll of its own, and separate
      // rolls don't add up to one chance. Their average catches do.
      const { flat, crit } = oneDay
        ? SKILL_RANKS["Frenzied Fish"]
        : FRENZIED_FISH_WEATHER_RANKS;
      const fromSkill = new Decimal(crit[rank - 1])
        .div(100)
        .add(flat[rank - 1])
        .toNumber();
      // With no roll left in it the total is exact, not an average.
      const isExact = oneDay && crit[rank - 1] === 0;

      return {
        labels: [
          gain(
            translate(
              isExact ? "weather.boost.fish" : "weather.boost.fishAverage",
              { amount: new Decimal(amount).add(fromSkill).toNumber() },
            ),
            {
              base: { value: `+${base}`, icon: fishFrenzyIcon },
              rows: [
                ...(guardian
                  ? [{ name: guardian, value: `+${fromGuardian}` }]
                  : []),
                { name: "Frenzied Fish", value: `+${fromSkill}` },
              ],
            },
          ),
        ],
        guardian,
      };
    }
  }
};

/**
 * What `event` gives the farm with or without its item and the season's
 * Guardian, for the hints that say what placing one would change: Heavy
 * Rains' crop yield, the Sun Shower's growth speed, Bee Migration's honey
 * rate and a windfall's bonus (which has no item). Undefined for a threat,
 * which an item or the Guardian just covers. `lureTier` is the farm's
 * Wildflower Lure's (see `getLureTier`). `game` decides which values apply
 * (see `isOneDayWeather`).
 */
export const getWeatherEventPayoff = ({
  event: { name, startAt },
  item,
  guardian,
  lureTier = 1,
  game,
}: {
  event: Pick<ScheduledWeatherEvent, "name" | "startAt">;
  item: boolean;
  guardian: boolean;
  lureTier?: LureTier;
  game: GameState;
}): number | undefined => {
  switch (name) {
    case "heavyRains": {
      const yields = getHeavyRainsCropYields(startAt, game);
      return item
        ? guardian
          ? yields.itemBlessed
          : yields.item
        : guardian
          ? yields.eventBlessed
          : yields.event;
    }

    case "sunshower": {
      const speeds = getSunShowerSpeeds(startAt, game);
      return item && guardian
        ? speeds.both
        : item || guardian
          ? speeds.boosted
          : speeds.base;
    }

    case "beeMigration": {
      const honey = getBeeMigrationHoney(startAt, game);
      const amount = new Decimal(guardian ? honey.eventBlessed : honey.event);
      return item
        ? amount
            .add(
              getLureHoneyBonus({
                tier: lureTier,
                blessed: guardian,
                startAt,
                game,
              }),
            )
            .toNumber()
        : amount.toNumber();
    }

    case "bountifulHarvest":
    case "fishFrenzy": {
      const amount = getBaseWindfallBonus(name, startAt, game);
      return guardian ? amount * 2 : amount;
    }

    default:
      return undefined;
  }
};

/**
 * What placing the item or the Guardian (`add`) adds on top of what's out, so
 * a hint's number adds to the event's label: e.g. +0.5 Crop Yield for the
 * Guardian during Heavy Rains with the Insulation out (+0.5 → +1).
 */
export const getWeatherEventGain = ({
  event,
  item,
  guardian,
  add,
  lureTier = 1,
  game,
}: {
  event: Pick<ScheduledWeatherEvent, "name" | "startAt">;
  item: boolean;
  guardian: boolean;
  add: "item" | "guardian";
  lureTier?: LureTier;
  game: GameState;
}): number | undefined => {
  const current = getWeatherEventPayoff({
    event,
    item,
    guardian,
    lureTier,
    game,
  });
  const next = getWeatherEventPayoff({
    event,
    item: item || add === "item",
    guardian: guardian || add === "guardian",
    lureTier,
    game,
  });
  if (current === undefined || next === undefined) return undefined;

  return new Decimal(next).sub(current).toNumber();
};
