import Decimal from "decimal.js-light";
import React, { useContext, useMemo, useRef, useState } from "react";
import { useSelector } from "@xstate/react";

import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { ButtonPanel, InnerPanel, OuterPanel } from "components/ui/Panel";
import { Label } from "components/ui/Label";
import { SUNNYSIDE } from "assets/sunnyside";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getRelativeTime, secondsToString } from "lib/utils/time";
import { SEASON_DETAILS } from "features/game/types/calendar";
import { ITEM_DETAILS } from "features/game/types/images";
import { populateSeason } from "features/game/lib/season";
import {
  getGuardianPlacedPeriods,
  getSeasonGuardian,
} from "features/game/lib/boostWindows";
import {
  GUARDIAN_BOOST,
  type SeasonGuardianName,
} from "features/game/lib/getActiveGuardian";
import {
  isOneDayWeather,
  WEATHER_EVENTS,
  type ScheduledWeatherEvent,
  type ScheduledWeatherOverlay,
  type WeatherEventName,
} from "features/game/types/weather";
import {
  getLureTier,
  type LureTier,
  WEATHER_ITEM_EVENTS,
  type WeatherItemName,
} from "features/game/types/weatherItems";
import {
  getUnprotectedThreat,
  getWeatherEvents,
  isCoveredByGuardian,
  isWeatherItemGreyed,
} from "features/game/lib/weatherItemCover";
import { getCollectiblesAcrossLocations } from "features/game/lib/collectibleBuilt";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";
import type { GameState, TemperateSeasonName } from "features/game/types/game";
import { getKeys } from "lib/object";
import { BoostsDisplay } from "components/ui/layouts/BoostsDisplay";
import {
  getWeatherEventBoosts,
  getWeatherEventGain,
  getWeatherEventPayoff,
  type WeatherEventBoosts,
  type WeatherBoostLabel,
} from "./weatherEventBoostLabels";

import calendarIcon from "assets/icons/calendar.webp";
import tornado from "assets/icons/tornado.webp";
import flood from "assets/icons/flood.webp";
import greatFreeze from "assets/icons/great-freeze.webp";
import locust from "assets/icons/locust.webp";
import sunshower from "assets/icons/sunshower.webp";
import fishFrenzy from "assets/icons/fish_frenzy.webp";
import bountifulHarvest from "assets/icons/bountiful_harvest_icon.webp";
import bee from "assets/icons/bee.webp";
import fullMoon from "assets/icons/full_moon.png";
import doubleDelivery from "assets/icons/double_delivery_icon.webp";

const DAY_MS = 24 * 60 * 60 * 1000;
const CALENDAR_DAYS = 28;

// TODO(Weather art): Heavy Rains and Bee Migration use stand-in icons until
// their own art is decided.
export const WEATHER_EVENT_ICONS: Record<WeatherEventName, string> = {
  flood,
  tornado,
  insectPlague: locust,
  greatFreeze,
  beeMigration: bee,
  sunshower,
  heavyRains: SUNNYSIDE.icons.water,
  bountifulHarvest,
  fishFrenzy,
  doubleDelivery,
  fullMoon,
};

const WEEKDAYS = [
  "days.mon",
  "days.tue",
  "days.wed",
  "days.thu",
  "days.fri",
  "days.sat",
  "days.sun",
] as const;

/** The item that covers each event, if it has one. */
const EVENT_ITEMS = getKeys(WEATHER_ITEM_EVENTS).reduce(
  (items, item) => ({ ...items, [WEATHER_ITEM_EVENTS[item]]: item }),
  {} as Partial<Record<WeatherEventName, WeatherItemName>>,
);

type ItemStatus = "placed" | "used" | "none";

/** Whether the farm has a fresh placed copy, only used ones, or none. */
const getItemStatus = (
  game: GameState,
  item: WeatherItemName,
  now: number,
): ItemStatus => {
  const placed = getCollectiblesAcrossLocations(game, item).filter(
    (placement) => !!placement.coordinates,
  );
  if (placed.length === 0) return "none";

  const events = getWeatherEvents(game);
  const fresh = placed.some(
    (placement) => !isWeatherItemGreyed({ game, item, placement, events, now }),
  );

  return fresh ? "placed" : "used";
};

export type ForecastState = {
  events: ScheduledWeatherEvent[];
  overlays: ScheduledWeatherOverlay[];
  items: Record<WeatherItemName, ItemStatus>;
  /** Whether the threat running now is uncovered. */
  unprotected: boolean;
  /**
   * The starts of the threats the season's Guardian covers: out at the start,
   * or placed now for one still to come.
   */
  guardianCovered: number[];
  /** The season Guardians placed now (Heavy Rains counts them while placed). */
  guardiansPlaced: SeasonGuardianName[];
  /** The season Guardians the player owns, placed or not. */
  guardiansOwned: SeasonGuardianName[];
  /** What each event does to the farm, by the event's start. */
  boosts: Record<number, WeatherEventBoosts>;
};

/** What the calendar needs from the game state at `now`. */
const getForecastState = (game: GameState, now: number): ForecastState => {
  const events = getWeatherEvents(game);
  const active = events.find(
    (event) => event.startAt <= now && now < event.endAt,
  );
  return {
    events: [...events],
    overlays: [...(game.weather?.overlays ?? [])],
    items: getKeys(WEATHER_ITEM_EVENTS).reduce(
      (statuses, item) => ({
        ...statuses,
        [item]: getItemStatus(game, item, now),
      }),
      {} as Record<WeatherItemName, ItemStatus>,
    ),
    unprotected:
      !!active &&
      WEATHER_EVENTS[active.name].kind === "threat" &&
      !!getUnprotectedThreat({ game, name: active.name, events, now }),
    guardianCovered: events
      .filter((event) => isCoveredByGuardian(game, event))
      .map((event) => event.startAt),
    guardiansPlaced: getKeys(GUARDIAN_BOOST).filter((guardian) =>
      getGuardianPlacedPeriods(game, guardian).some(
        (period) => period.from <= now && now < period.to,
      ),
    ),
    guardiansOwned: getKeys(GUARDIAN_BOOST).filter((guardian) =>
      game.inventory[guardian]?.gte(1),
    ),
    boosts: events.reduce(
      (boosts, event) => ({
        ...boosts,
        [event.startAt]: getWeatherEventBoosts({
          game,
          event,
          events,
          now,
        }),
      }),
      {} as Record<number, WeatherEventBoosts>,
    ),
  };
};

// The slices the forecast reads: the weather, where weather items and
// Guardians can be placed, their placement history and which season Guardians
// the player owns (as a string, so other inventory changes don't rebuild it).
const _weather = (state: MachineState) => state.context.state.weather;
const _collectibles = (state: MachineState) => state.context.state.collectibles;
const _home = (state: MachineState) => state.context.state.home;
const _interior = (state: MachineState) => state.context.state.interior;
const _boostHistory = (state: MachineState) => state.context.state.boostHistory;
const _lureTier = (state: MachineState) => getLureTier(state.context.state);
// The whole state: beta testers get the one-day events earlier, behind a
// feature flag that may read any of it (see `getOneDayWeatherFrom`).
const _game = (state: MachineState) => state.context.state;
// Weather items are sold from the Desert onward.
const _hasWeatherShop = (state: MachineState) =>
  hasRequiredIslandExpansion(state.context.state.island.type, "desert");
// The weather items the player owns, placed or in the chest (as a string,
// like the Guardians below).
const _ownedWeatherItems = (state: MachineState) =>
  getKeys(WEATHER_ITEM_EVENTS)
    .filter((item) => state.context.state.inventory[item]?.gte(1))
    .join(",");
const _ownedGuardians = (state: MachineState) =>
  getKeys(GUARDIAN_BOOST)
    .filter((guardian) => state.context.state.inventory[guardian]?.gte(1))
    .join(",");

// Frenzied Fish adds to the Fish Frenzy label.
const _frenziedFish = (state: MachineState) =>
  state.context.state.bumpkin.skills["Frenzied Fish"];

const DAY_FORMAT = new Intl.DateTimeFormat(navigator.language, {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const formatDay = (at: number) => DAY_FORMAT.format(at);

const CLOCK_FORMAT = new Intl.DateTimeFormat(navigator.language, {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "UTC",
});

/** The Sunflower Clock: UTC time, written like the old calendar's (06:29am). */
const formatClock = (at: number) =>
  CLOCK_FORMAT.format(at).toLowerCase().replace(/\s/g, "");

/**
 * The forecast and the farm's readiness for it at `now`, recomputed only when
 * the weather, a placement, Frenzied Fish or the clock changes.
 */
export const useForecastState = (now: number): ForecastState => {
  const { gameService } = useContext(Context);

  const weather = useSelector(gameService, _weather);
  const collectibles = useSelector(gameService, _collectibles);
  const home = useSelector(gameService, _home);
  const interior = useSelector(gameService, _interior);
  const boostHistory = useSelector(gameService, _boostHistory);
  const ownedGuardians = useSelector(gameService, _ownedGuardians);
  const frenziedFish = useSelector(gameService, _frenziedFish);

  return useMemo(
    () => getForecastState(gameService.getSnapshot().context.state, now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      weather,
      collectibles,
      home,
      interior,
      boostHistory,
      ownedGuardians,
      frenziedFish,
      now,
    ],
  );
};

export type ForecastDay = {
  startAt: number;
  dateNumber: number;
  season: TemperateSeasonName;
  event?: ScheduledWeatherEvent;
  overlays: ScheduledWeatherOverlay[];
};

/** `count` days from `from` (a day's start), each with its event and overlays. */
export const getForecastDays = ({
  events,
  overlays,
  from,
  count,
}: {
  events: readonly ScheduledWeatherEvent[];
  overlays: readonly ScheduledWeatherOverlay[];
  from: number;
  count: number;
}): ForecastDay[] =>
  Array.from({ length: count }, (_, index) => {
    const startAt = from + index * DAY_MS;

    return {
      startAt,
      dateNumber: new Date(startAt).getUTCDate(),
      season: populateSeason(startAt).season,
      event: events.find(
        (event) => event.startAt <= startAt && startAt < event.endAt,
      ),
      // Before ONE_DAY_WEATHER_FROM these share a day with a longer event.
      overlays: overlays.filter(
        (overlay) =>
          overlay.startAt >= startAt && overlay.startAt < startAt + DAY_MS,
      ),
    };
  });

/** One day of the forecast: its date, season, event and overlays. */
export const ForecastDayCard: React.FC<{
  day: ForecastDay;
  selected: boolean;
  isPast: boolean;
  onClick: () => void;
}> = ({ day, selected, isPast, onClick }) => (
  <ButtonPanel
    selected={selected}
    variant={isPast ? "secondary" : "primary"}
    className="min-h-[58px] w-full relative"
    onClick={onClick}
  >
    <div className="flex items-center justify-center w-full h-full">
      <span className="absolute text-xxs -top-1 -left-0.5">
        {day.dateNumber}
      </span>
      <div className="flex justify-center -space-x-2 mt-2.5 mb-1">
        {[...(day.event ? [day.event] : []), ...day.overlays].map(
          ({ name }) => (
            <img
              key={name}
              src={WEATHER_EVENT_ICONS[name]}
              className="w-5 shrink-0 object-contain"
            />
          ),
        )}
      </div>
      <img
        src={SEASON_DETAILS[day.season].icon}
        className="absolute h-[20px] -top-[11px] -right-[11px]"
      />
    </div>
  </ButtonPanel>
);

interface Props {
  now: number;
}

/**
 * The weather calendar: this week and the next three, one card per day with
 * its event, and the details of the picked day (today by default).
 */
export const WeatherForecast: React.FC<Props> = ({ now }) => {
  const { t } = useAppTranslation();

  const {
    events,
    overlays,
    items,
    unprotected,
    guardianCovered,
    guardiansPlaced,
    guardiansOwned,
    boosts,
  } = useForecastState(now);

  const monday = populateSeason(now).startedAt;
  const todayIndex = Math.floor((now - monday) / DAY_MS);
  // The picked day by its start, so a new week (past Monday 00:00 UTC) falls
  // back to today instead of keeping an index into the old week.
  const [pickedAt, setPickedAt] = useState<number>();

  const days = getForecastDays({
    events,
    overlays,
    from: monday,
    count: CALENDAR_DAYS,
  });

  const pickedIndex = days.findIndex((date) => date.startAt === pickedAt);
  const selected = pickedIndex === -1 ? todayIndex : pickedIndex;
  const day = days[selected];
  const today = days[todayIndex];

  return (
    <OuterPanel className="flex flex-col gap-1">
      <InnerPanel className="flex flex-col p-1">
        <div className="flex justify-between px-1 pb-2">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-1 text-xs sm:text-sm">
              <span>{formatDay(now)}</span>
              <img src={calendarIcon} className="h-6 sm:h-7" />
            </div>
            <div className="flex items-center space-x-1">
              <span className="text-xs sm:text-sm">
                {t(`season.${today.season}`)}
              </span>
              <img
                src={SEASON_DETAILS[today.season].icon}
                className="w-5 sm:w-6"
              />
            </div>
          </div>
          <div className="flex flex-col items-end space-y-1">
            <p className="text-xs whitespace-nowrap text-end">
              {t("sunflowerClock")}
            </p>
            <div className="flex items-center">
              <img
                src={SUNNYSIDE.icons.stopwatch}
                className="h-4 mr-1 object-contain"
              />
              <span className="text-xs">{formatClock(now)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 mb-2">
          {WEEKDAYS.map((weekday) => (
            <div key={weekday} className="ml-1 text-xs sm:text-sm">
              {t(weekday)}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {days.map((date, index) => (
            <ForecastDayCard
              key={date.startAt}
              day={date}
              selected={index === selected}
              isPast={index < todayIndex}
              onClick={() => setPickedAt(date.startAt)}
            />
          ))}
        </div>
      </InnerPanel>

      <InnerPanel className="flex flex-col gap-2 p-2">
        <div>
          <Label type="default" icon={SEASON_DETAILS[day.season].icon}>
            {t("weather.dayInSeason", {
              day: formatDay(day.startAt),
              season: t(`season.${day.season}`),
            })}
          </Label>
        </div>

        <ForecastDayDetails
          day={day}
          now={now}
          events={events}
          items={items}
          unprotected={unprotected}
          guardianCovered={guardianCovered}
          guardiansPlaced={guardiansPlaced}
          guardiansOwned={guardiansOwned}
          boosts={boosts}
        />
      </InnerPanel>
    </OuterPanel>
  );
};

/** The picked day's event, whether the farm is ready for it, and overlays. */
export const ForecastDayDetails: React.FC<
  Pick<
    ForecastState,
    | "events"
    | "items"
    | "unprotected"
    | "guardianCovered"
    | "guardiansPlaced"
    | "guardiansOwned"
    | "boosts"
  > & { day: ForecastDay; now: number }
> = ({
  day,
  now,
  events,
  items,
  unprotected,
  guardianCovered,
  guardiansPlaced,
  guardiansOwned,
  boosts,
}) => {
  const { t } = useAppTranslation();
  const { event } = day;

  return (
    <>
      {event && (
        <>
          <div className="flex flex-wrap items-center gap-1">
            <Label type="vibrant">{t(`weather.events.${event.name}`)}</Label>
            <EventTimeLabel event={event} now={now} />
          </div>
          <div className="flex items-center gap-2 ml-1">
            <img
              src={WEATHER_EVENT_ICONS[event.name]}
              className="w-8 object-contain"
            />
            <div className="flex flex-col">
              <span className="text-xs">
                {boosts[event.startAt]?.description ??
                  t(`weather.effects.${event.name}`)}
              </span>
              <span className="text-xxs">
                {event.endAt - event.startAt <= DAY_MS
                  ? formatDay(event.startAt)
                  : t("weather.dateRange", {
                      start: formatDay(event.startAt),
                      end: formatDay(event.endAt - 1),
                    })}
              </span>
            </div>
          </div>
          <BoostLabels labels={boosts[event.startAt]?.labels ?? []} />
          {event.endAt > now && (
            <ProtectionRow
              event={event}
              now={now}
              events={events}
              items={items}
              unprotected={unprotected}
              guardianCovered={guardianCovered}
              guardiansPlaced={guardiansPlaced}
              guardiansOwned={guardiansOwned}
              boostGuardian={boosts[event.startAt]?.guardian}
            />
          )}
        </>
      )}

      {!event && day.overlays.length === 0 && (
        <span className="text-xs ml-1">{t("weather.noEvents")}</span>
      )}

      {day.overlays.map((overlay) => (
        <React.Fragment key={overlay.name}>
          <div className="flex flex-wrap items-center gap-1">
            <Label type="vibrant">{t(`weather.events.${overlay.name}`)}</Label>
            <EventTimeLabel event={overlay} now={now} />
          </div>
          <div className="flex items-center gap-2 ml-1">
            <img
              src={WEATHER_EVENT_ICONS[overlay.name]}
              className="w-8 object-contain"
            />
            <div className="flex flex-col">
              <span className="text-xs">
                {t(`weather.effects.${overlay.name}`)}
              </span>
              <span className="text-xxs">{formatDay(overlay.startAt)}</span>
            </div>
          </div>
        </React.Fragment>
      ))}
    </>
  );
};

/**
 * What the event does to the farm, styled like an item's boost labels. A
 * label with a breakdown opens the "Boosts applied" panel when clicked.
 */
export const BoostLabels: React.FC<{ labels: WeatherBoostLabel[] }> = ({
  labels,
}) =>
  labels.length > 0 ? (
    <div className="flex flex-wrap gap-1 ml-1">
      {labels.map((label) =>
        label.breakdown ? (
          <BreakdownLabel key={label.shortDescription} label={label} />
        ) : (
          <Label
            key={label.shortDescription}
            type={label.labelType}
            icon={label.boostTypeIcon}
          >
            {label.shortDescription}
          </Label>
        ),
      )}
    </div>
  ) : null;

const _state = (state: MachineState) => state.context.state;

/** A boost label that opens its "Boosts applied" panel when clicked. */
const BreakdownLabel: React.FC<{ label: WeatherBoostLabel }> = ({
  label: { shortDescription, labelType, boostTypeIcon, breakdown },
}) => {
  const { gameService } = useContext(Context);
  // The panel reads the farm for its icons and skill ranks.
  const state = useSelector(gameService, _state);
  const [show, setShow] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);

  if (!breakdown) return null;

  return (
    <div ref={anchorRef} className="w-fit">
      <Label
        type={labelType}
        icon={boostTypeIcon}
        secondaryIcon={SUNNYSIDE.icons.lightning}
        onClick={() => setShow((open) => !open)}
      >
        {shortDescription}
      </Label>
      <BoostsDisplay
        boosts={breakdown.rows}
        base={breakdown.base}
        show={show}
        state={state}
        onClick={() => setShow(false)}
        anchorRef={anchorRef}
        portalAlign="left"
      />
    </div>
  );
};

export const EventTimeLabel: React.FC<{
  event: { startAt: number; endAt: number };
  now: number;
}> = ({ event, now }) => {
  const { t } = useAppTranslation();

  if (event.endAt <= now) {
    return <Label type="default">{t("weather.ended")}</Label>;
  }

  const text =
    event.startAt <= now
      ? t("weather.timeLeft", {
          time: secondsToString((event.endAt - now) / 1000, {
            length: "medium",
          }),
        })
      : getRelativeTime(event.startAt, now, "medium");

  return (
    <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
      {text}
    </Label>
  );
};

/** The events whose item or Guardian adds to a boost, and what they add to. */
type BoostEventName = "heavyRains" | "sunshower" | "beeMigration";
const isBoostEvent = (name: WeatherEventName): name is BoostEventName =>
  name === "heavyRains" || name === "sunshower" || name === "beeMigration";

/** The event's item and the season's Guardian, and whether the farm is ready. */
export const ProtectionRow: React.FC<{
  event: ScheduledWeatherEvent;
  now: number;
  events: ScheduledWeatherEvent[];
  items: Record<WeatherItemName, ItemStatus>;
  unprotected: boolean;
  /** The starts of the threats the season's Guardian covers. */
  guardianCovered: number[];
  guardiansPlaced: SeasonGuardianName[];
  guardiansOwned: SeasonGuardianName[];
  /** The season's Guardian, when it raises a positive event's boost. */
  boostGuardian?: SeasonGuardianName;
}> = ({
  event,
  now,
  events,
  items,
  unprotected,
  guardianCovered,
  guardiansPlaced,
  guardiansOwned,
  boostGuardian,
}) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const lureTier = useSelector(gameService, _lureTier);
  const farm = useSelector(gameService, _game);
  const hasWeatherShop = useSelector(gameService, _hasWeatherShop);
  const ownedWeatherItems = useSelector(gameService, _ownedWeatherItems);

  const item = EVENT_ITEMS[event.name];
  const isActive = event.startAt <= now;
  const seasonGuardian = getSeasonGuardian(event.startAt);
  const guardianOut =
    !!seasonGuardian && guardiansPlaced.includes(seasonGuardian);
  // A Guardian that isn't out is only suggested to a player who owns it.
  const suggestGuardian =
    !!seasonGuardian && !guardianOut && guardiansOwned.includes(seasonGuardian);
  const payoff = (withItem: boolean, withGuardian: boolean) =>
    getWeatherEventPayoff({
      event,
      item: withItem,
      guardian: withGuardian,
      lureTier,
      game: farm,
    }) ?? 0;
  // What placing the item or the Guardian adds on top of what's out, so the
  // hint's number adds to the event's label.
  const gain = (
    out: { item: boolean; guardian: boolean },
    add: "item" | "guardian",
  ) => getWeatherEventGain({ event, ...out, add, lureTier, game: farm }) ?? 0;

  // The Guardian raising a positive event, shown like it is for threats. A
  // windfall's Guardian counts if it was out at the start; the others count
  // while it stays placed.
  // A running windfall keeps its doubled bonus even if the Guardian has been
  // picked up since, so its label names the bonus rather than the placement.
  const boostGuardianRow = boostGuardian && (
    <GuardianRow
      guardian={boostGuardian}
      label={
        !item && isActive
          ? t("weather.bonusDoubled")
          : t("weather.itemPlaced", { item: boostGuardian })
      }
      hint={
        item
          ? t("weather.hint.guardianBoost", { guardian: boostGuardian })
          : isActive
            ? t("weather.hint.guardianDoubled", { guardian: boostGuardian })
            : t("weather.hint.guardianDouble")
      }
    />
  );

  // The season's Guardian, owned but not out, and what placing it would do.
  const missingGuardianRow = (hint: string) =>
    seasonGuardian && (
      <GuardianRow
        guardian={seasonGuardian}
        label={t("weather.noItem", { item: seasonGuardian })}
        labelType="default"
        hint={hint}
      />
    );

  if (!item) {
    if (boostGuardianRow) return boostGuardianRow;
    // Double Delivery and the Full Moon have no use for a Guardian. A windfall
    // only counts one that is out when it starts.
    if (
      WEATHER_EVENTS[event.name].kind === "special" ||
      !suggestGuardian ||
      isActive
    )
      return null;

    const amount = gain({ item: false, guardian: false }, "guardian");
    return missingGuardianRow(
      event.name !== "fishFrenzy"
        ? t("weather.hint.guardianPlaceWindfall", { amount })
        : isOneDayWeather(event.startAt, farm)
          ? t("weather.hint.guardianPlaceFish", { amount })
          : t("weather.hint.guardianPlaceFishChance", {
              chance: new Decimal(amount).mul(100).toNumber(),
            }),
    );
  }

  const isThreat = WEATHER_EVENTS[event.name].kind === "threat";
  const status = items[item];
  const guardian =
    guardianCovered.includes(event.startAt) && getSeasonGuardian(event.startAt);
  // A placed copy is used on the first matching event it meets, so an
  // earlier one still to come uses it before this one.
  const usedFirstBy =
    !isActive &&
    events.find(
      (other) =>
        other.name === event.name &&
        other.startAt < event.startAt &&
        other.endAt > now &&
        !guardianCovered.includes(other.startAt),
    );

  if (guardian) {
    return (
      <GuardianRow
        guardian={guardian}
        label={
          isActive
            ? t("weather.protected")
            : t("weather.itemPlaced", { item: guardian })
        }
        hint={
          isActive
            ? t("weather.hint.guardianProtects", { guardian })
            : t("weather.hint.guardianKeep")
        }
      />
    );
  }

  // A copy renewed or placed now would go to that earlier event first.
  const afterEarlierHint =
    usedFirstBy &&
    t(
      status === "none" ? "weather.hint.placeAfter" : "weather.hint.renewAfter",
      {
        item,
        day: formatDay(usedFirstBy.endAt - 1),
      },
    );

  // What placing or renewing the item, or placing the Guardian, adds to
  // what's out now.
  const itemCounts = status === "placed" && !usedFirstBy;
  const withItem = gain({ item: itemCounts, guardian: guardianOut }, "item");
  const withGuardian = gain({ item: itemCounts, guardian: false }, "guardian");
  // A crafted or renewed Lure takes a new flower, so its gain is a range.
  const lureGain = (lureTier: LureTier) =>
    getWeatherEventGain({
      event,
      item: false,
      guardian: guardianOut,
      add: "item",
      lureTier,
      game: farm,
    }) ?? 0;
  const lureRange = { min: lureGain(1), max: lureGain(4) };

  let guardianRow: React.ReactNode = boostGuardianRow;
  if (isThreat) {
    // A threat only counts a Guardian that is out when it starts, and isn't
    // worth one when its item already covers it.
    if (suggestGuardian && !isActive && !itemCounts) {
      guardianRow = missingGuardianRow(t("weather.hint.guardianPlaceProtect"));
    }
  } else if (event.name === "heavyRains" && guardianOut && !boostGuardian) {
    // Out without the Insulation, the Guardian only stops the loss.
    guardianRow = seasonGuardian && (
      <GuardianRow
        guardian={seasonGuardian}
        label={t("weather.itemPlaced", { item: seasonGuardian })}
        hint={t("weather.hint.guardianRainsStops", {
          guardian: seasonGuardian,
          amount: -payoff(false, false),
        })}
      />
    );
  } else if (suggestGuardian && isBoostEvent(event.name)) {
    guardianRow = missingGuardianRow(
      {
        heavyRains: itemCounts
          ? t("weather.hint.guardianPlaceCropYield", { amount: withGuardian })
          : t("weather.hint.guardianPlaceStopsLoss", {
              amount: -payoff(false, false),
            }),
        sunshower: t("weather.hint.guardianPlaceCropGrowthSpeed", {
          speed: withGuardian,
        }),
        beeMigration: t("weather.hint.guardianPlaceHoneyRate", {
          amount: withGuardian,
        }),
      }[event.name],
    );
  }

  // Before the Desert the player can't get the item, so only a copy they
  // already have (placed, or waiting in the chest) gets a row.
  if (
    !hasWeatherShop &&
    status === "none" &&
    !ownedWeatherItems.split(",").includes(item)
  )
    return <>{guardianRow}</>;

  // Heavy Rains costs harvests without its item or the Guardian, like a threat.
  const hurtsWithoutItem =
    isThreat || (event.name === "heavyRains" && !guardianOut);

  let label: React.ReactNode;
  let hint: string;

  if (isThreat && isActive) {
    label = unprotected ? (
      <Label type="danger">{t("weather.unprotected")}</Label>
    ) : (
      <Label type="success">{t("weather.protected")}</Label>
    );
    hint = !unprotected
      ? t("weather.hint.keep")
      : status === "used"
        ? t("weather.hint.renew")
        : t("weather.hint.protect", { item });
  } else if (status === "placed" && afterEarlierHint) {
    label = (
      <Label type={hurtsWithoutItem ? "danger" : "default"}>
        {t("weather.itemUsedFirst", { item })}
      </Label>
    );
    hint = afterEarlierHint;
  } else if (status === "placed") {
    label = <Label type="success">{t("weather.itemPlaced", { item })}</Label>;
    hint = t("weather.hint.keep");
  } else if (status === "used") {
    label = (
      <Label type={hurtsWithoutItem ? "danger" : "default"}>
        {t("weather.itemUsed", { item })}
      </Label>
    );
    hint =
      afterEarlierHint ||
      (isBoostEvent(event.name)
        ? {
            heavyRains: t("weather.hint.renewCropYield", { amount: withItem }),
            sunshower: t("weather.hint.renewCropGrowthSpeed", {
              speed: withItem,
            }),
            beeMigration: t("weather.hint.renewHoneyRateRange", lureRange),
          }[event.name]
        : t("weather.hint.renew"));
  } else {
    label = (
      <Label type={hurtsWithoutItem ? "danger" : "default"}>
        {t("weather.noItem", { item })}
      </Label>
    );
    hint =
      afterEarlierHint ||
      (isBoostEvent(event.name)
        ? {
            heavyRains: t("weather.hint.placeCropYield", {
              item,
              amount: withItem,
            }),
            sunshower: t("weather.hint.placeCropGrowthSpeed", {
              item,
              speed: withItem,
            }),
            beeMigration: t("weather.hint.placeHoneyRateRange", {
              item,
              ...lureRange,
            }),
          }[event.name]
        : t("weather.hint.protect", { item }));
  }

  return (
    <>
      {guardianRow}
      <div className="flex items-center gap-2 ml-1">
        <img src={ITEM_DETAILS[item].image} className="w-8 object-contain" />
        <div className="flex flex-col items-start gap-1">
          {label}
          <span className="text-xxs">{hint}</span>
        </div>
      </div>
    </>
  );
};

const GuardianRow: React.FC<{
  guardian: SeasonGuardianName;
  label: string;
  /** Green while it's out; grey for one the player could place. */
  labelType?: "success" | "default";
  hint: string;
}> = ({ guardian, label, labelType = "success", hint }) => (
  <div className="flex items-center gap-2 ml-1">
    <img src={ITEM_DETAILS[guardian].image} className="w-8 object-contain" />
    <div className="flex flex-col items-start gap-1">
      <Label type={labelType}>{label}</Label>
      <span className="text-xxs">{hint}</span>
    </div>
  </div>
);
