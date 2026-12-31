import { NoticeboardItems } from "features/world/ui/kingdom/KingdomNoticeboard";
import React, { useContext } from "react";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState } from "features/game/types/game";

import lightingIcon from "assets/icons/lightning.png";
import page from "public/world/page.png";
import { SUNNYSIDE } from "assets/sunnyside";
import type { TemperateSeasonName } from "features/game/types/game";
import { getKeys } from "lib/object";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { SEASON_ICONS } from "features/island/buildings/components/building/market/SeasonalSeeds";
import { Label } from "components/ui/Label";
import {
  getOneDayWeatherFrom,
  isOneDayWeather,
  isProtectionThreat,
  WEATHER_EVENTS,
  type WeatherEventName,
} from "features/game/types/weather";
import {
  WEATHER_ITEM_EVENTS,
  type WeatherItemName,
} from "features/game/types/weatherItems";
import {
  getBaseWindfallBonus,
  type WindfallName,
} from "features/game/lib/weatherItemCover";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import { WEATHER_EVENT_ICONS } from "./WeatherForecast";
import { useNow } from "lib/utils/hooks/useNow";
import { PRE_ACTION_TICK_MS } from "features/game/lib/timerDisplay";

// The whole state: beta testers get the one-day events earlier, behind a
// feature flag that may read any of it (see `getOneDayWeatherFrom`).
const _game = (state: MachineState) => state.context.state;

export const WeatherGuide: React.FC = () => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const game = useSelector(gameService, _game);
  // Live until the one-day events start, so an open guide switches over.
  const now = useNow({
    live: true,
    intervalMs: PRE_ACTION_TICK_MS,
    autoEndAt: getOneDayWeatherFrom(game),
  });
  const oneDayEvents = isOneDayWeather(now, game);

  return (
    <div className="max-h-[300px] overflow-y-auto scrollable pr-0.5">
      <NoticeboardItems
        items={[
          {
            icon: lightingIcon,
            text: t("season.watchOutForSpecialEvents"),
          },
          {
            icon: SUNNYSIDE.icons.heart,
            text: t("season.protectYourFarm"),
          },
          {
            icon: page,
            text: t("season.PlaceProtectiveEquipment"),
          },
          {
            icon: SUNNYSIDE.icons.stopwatch,
            text: oneDayEvents
              ? t("weather.guide.threatDuration")
              : t("weather.guide.duration"),
          },
        ]}
      />

      <Label type="default" className="my-2">
        {t("season.possibleEvents")}
      </Label>

      <WeatherEvents names={getKeys(WEATHER_EVENTS)} />
    </div>
  );
};

/** The item that covers each weather event, if it has one. */
const WEATHER_EVENT_ITEMS = getKeys(WEATHER_ITEM_EVENTS).reduce(
  (items, item) => ({ ...items, [WEATHER_ITEM_EVENTS[item]]: item }),
  {} as Partial<Record<WeatherEventName, WeatherItemName>>,
);

/** What a windfall gives, before the Guardian doubles it. */
const windfallLabel = (
  name: WindfallName,
  now: number,
  game: GameState,
  t: ReturnType<typeof useAppTranslation>["t"],
) => {
  const amount = getBaseWindfallBonus(name, now, game);

  if (name === "bountifulHarvest") {
    return t("weather.guide.bountifulHarvest", { amount });
  }

  return isOneDayWeather(now, game)
    ? t("weather.guide.fishFrenzy", { amount })
    : t("weather.guide.fishFrenzyChance", { chance: Math.round(amount * 100) });
};

const isWindfall = (name: WeatherEventName): name is WindfallName =>
  name === "bountifulHarvest" || name === "fishFrenzy";

/** The weather events, with the item that covers each and what it does. */
const WeatherEvents: React.FC<{
  names: WeatherEventName[];
}> = ({ names }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const game = useSelector(gameService, _game);
  // Live until the one-day events start, so an open guide switches over.
  const now = useNow({
    live: true,
    intervalMs: PRE_ACTION_TICK_MS,
    autoEndAt: getOneDayWeatherFrom(game),
  });

  return (
    <>
      {names.map((name, index) => {
        const item = WEATHER_EVENT_ITEMS[name];
        const itemName = item ? getTranslatedItemName(item) : "";
        const isThreat = isProtectionThreat(name);
        // Same hints as the forecast: Heavy Rains shrinks harvests without
        // its item, so it reads like a threat.
        const itemHint =
          item &&
          (isThreat
            ? t("weather.hint.protect", { item: itemName })
            : name === "heavyRains"
              ? t("weather.hint.avoidLoss", { item: itemName })
              : t("weather.hint.boost", { item: itemName }));

        return (
          <EventRow
            key={name}
            stripe={index % 2 === 0 ? "bg-brown-100" : ""}
            icon={WEATHER_EVENT_ICONS[name]}
            title={t(`weather.events.${name}`)}
            seasons={WEATHER_EVENTS[name].seasons}
            description={t(`weather.effects.${name}`)}
          >
            {isWindfall(name) && (
              <div className="flex flex-col items-start mt-1">
                <Label type="success" icon={SUNNYSIDE.icons.heart}>
                  {windfallLabel(name, now, game, t)}
                </Label>
                <p className="text-xxs mt-0.5">
                  {t("weather.guide.guardianDoubles")}
                </p>
              </div>
            )}
            {item && (
              <div className="flex items-center gap-1 mt-1">
                <img
                  src={ITEM_DETAILS[item].image}
                  className="w-6 object-contain"
                />
                <p className="text-xxs">{itemHint}</p>
              </div>
            )}
          </EventRow>
        );
      })}
    </>
  );
};

const EventRow: React.FC<
  React.PropsWithChildren<{
    /** The alternating row background. */
    stripe: string;
    icon: string;
    title: string;
    seasons: TemperateSeasonName[];
    description: string;
  }>
> = ({ stripe, icon, title, seasons, description, children }) => (
  <div className={`flex justify-between items-start p-2 ${stripe}`}>
    <img src={icon} className="w-8 mr-2" />
    <div className="flex-1">
      <div className="flex justify-between">
        <p className="text-sm">{title}</p>
        <div className="flex items-center">
          {seasons.map((season) => (
            <img key={season} src={SEASON_ICONS[season]} className="h-4 ml-1" />
          ))}
        </div>
      </div>
      <p className="text-xs">{description}</p>
      {children}
    </div>
  </div>
);
