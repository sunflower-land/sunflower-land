import Decimal from "decimal.js-light";

import type { BuffLabel } from "features/game/types";
import type { BoostName, GameState } from "features/game/types/game";
import type { ScheduledWeatherEvent } from "features/game/types/weather";
import {
  getUnprotectedThreat,
  getWindfallBonus,
  type WeatherEvents,
} from "features/game/lib/weatherItemCover";
import {
  FLOOD_SPEED,
  getGuardianPlacedPeriods,
  getSeasonGuardian,
  getWeatherSunShowerWindows,
} from "features/game/lib/boostWindows";
import {
  GUARDIAN_BOOST,
  type SeasonGuardianName,
} from "features/game/lib/getActiveGuardian";
import {
  FLOOD_HONEY_FACTOR,
  getWeatherHoneyBonus,
} from "features/game/lib/weatherHoney";
import { getHeavyRainsCropYield } from "features/game/lib/weatherHeavyRains";
import { TORNADO_DISABLED_SHARE } from "features/game/lib/weatherTornado";
import { GREAT_FREEZE_PLOT_SHARE } from "features/game/lib/weatherGreatFreeze";
import { translate } from "lib/i18n/translate";
import { SUNNYSIDE } from "assets/sunnyside";
import powerup from "assets/icons/level_up.png";

/** What an unprotected Insect Plague multiplies each crop harvest by. */
const INSECT_PLAGUE_YIELD = 0.5;

export type WeatherEventBoosts = {
  labels: BuffLabel[];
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

/**
 * What `event` does to the farm, as boost labels: while it runs, what applies
 * now; before it starts, what would apply at its start with what is on the
 * farm now (the effect helpers read placed items and Guardians that way).
 * Nothing once it has ended, or for a threat that is covered.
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
  const threat = (label: string): WeatherEventBoosts =>
    getUnprotectedThreat({ game, name: event.name, events, now: at })
      ? { labels: [loss(label)] }
      : NONE;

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
        : NONE;

    case "tornado":
      return threat(
        translate("weather.boost.buildingsDisabled", {
          percent: percent(TORNADO_DISABLED_SHARE),
        }),
      );

    case "insectPlague":
      return threat(
        translate("weather.boost.cropYieldMultiplier", {
          multiplier: INSECT_PLAGUE_YIELD,
        }),
      );

    case "greatFreeze":
      return threat(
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
          guardian: findGuardian(boostsUsed),
        };
      }
      if (amount < 0) {
        return {
          labels: [
            loss(translate("weather.boost.cropYieldLoss", { amount: -amount })),
          ],
        };
      }
      return NONE;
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
