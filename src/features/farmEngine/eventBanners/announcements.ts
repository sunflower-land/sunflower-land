import type { Auction } from "features/game/lib/auctionMachine";
import type { GameState, TemperateSeasonName } from "features/game/types/game";
import { CHAPTERS, type ChapterName } from "features/game/types/chapters";
import { getWeatherEventBoosts } from "features/game/expansion/components/temperateSeason/weatherEventBoostLabels";
import {
  getActiveWeather,
  type ScheduledWeatherEvent,
  WEATHER_EVENTS,
  type WeatherEventName,
} from "features/game/types/weather";
import {
  getWeatherEvents,
  getWeatherItemCover,
  isCoveredByGuardian,
} from "features/game/lib/weatherItemCover";
import { getSeasonGuardian } from "features/game/lib/boostWindows";
import type { SeasonGuardianName } from "features/game/lib/getActiveGuardian";
import {
  WEATHER_ITEM_EVENTS,
  type WeatherItemName,
} from "features/game/types/weatherItems";
import { translate } from "lib/i18n/translate";
import { getKeys } from "lib/object";
import { hasTimeBasedFeatureAccess } from "lib/flags";
import { getStream } from "features/game/components/modal/components/Streams";
import {
  isNewTemperateSeason,
  setLastTemperateSeasonStartedAt,
} from "features/game/lib/temperateSeason";

/**
 * The live moments that get a banner. `id` names one occurrence: each is
 * announced once on this device, and only while it is on.
 */
export type Announcement = { id: string } & (
  | { kind: "newYear" }
  | { kind: "chapter"; chapter: ChapterName }
  | { kind: "auction"; auction: Auction }
  | { kind: "loveIsland" }
  | { kind: "stream" }
  | { kind: "season"; season: TemperateSeasonName }
  | ({ kind: "weather"; weather: WeatherEventName } & WeatherImpact)
);

/** What a weather event means for this farm. */
export type WeatherImpact = {
  /** What it does, in a few words. Nothing when the farm is spared. */
  effect?: string;
  /** For weather that does harm: what spared the farm, or would have. */
  protection?: {
    name: WeatherItemName | SeasonGuardianName;
    isProtected: boolean;
  };
};

export type AnnouncementKind = Announcement["kind"];

/** New Year's Day 2027, by the game's day (UTC). */
const NEW_YEARS_DAY = {
  startAt: new Date("2027-01-01T00:00:00Z").getTime(),
  endAt: new Date("2027-01-02T00:00:00Z").getTime(),
};

/** A chapter is news until its tasks begin: one week, unless it says. */
const CHAPTER_NEWS_MS = 7 * 24 * 60 * 60 * 1000;

/** The chapter that has just begun. None, if the calendar has run out. */
const getNewChapter = (now: number): ChapterName | undefined =>
  getKeys(CHAPTERS).find((chapter) => {
    const { startDate, tasksBegin } = CHAPTERS[chapter];
    const startAt = startDate.getTime();
    const endAt = tasksBegin?.getTime() ?? startAt + CHAPTER_NEWS_MS;
    return isOn({ startAt, endAt })(now);
  });

const isOn = ({ startAt, endAt }: { startAt: number; endAt: number }) => {
  return (now: number) => now >= startAt && now < endAt;
};

/**
 * The weather, and before ONE_DAY_WEATHER_FROM the Double Delivery or Full
 * Moon on top of it. Each is one run from its start to its end, however many
 * days that is, so a three day Flood is announced once.
 */
function getLiveWeather(game: GameState, now: number): Announcement[] {
  if (!hasTimeBasedFeatureAccess({ featureName: "WEATHER", game, now })) {
    return [];
  }
  const running = getActiveWeather({ weather: game.weather, now });
  const overlays = (game.weather?.overlays ?? []).filter((overlay) =>
    isOn(overlay)(now),
  );
  return [...(running ? [running] : []), ...overlays].map((event) => ({
    kind: "weather",
    id: `${event.startAt}`,
    weather: event.name,
    ...getWeatherImpact(game, event, now),
  }));
}

export function getWeatherImpact(
  game: GameState,
  event: ScheduledWeatherEvent,
  now: number,
): WeatherImpact {
  // The same for every farm, so they have no boost label to borrow.
  if (event.name === "doubleDelivery") {
    return { effect: translate("weather.banner.doubleDelivery") };
  }
  if (event.name === "fullMoon") {
    return { effect: translate("weather.banner.fullMoon") };
  }

  const events = getWeatherEvents(game);
  const [label] = getWeatherEventBoosts({ game, event, events, now }).labels;
  const effect = label?.shortDescription;

  const isHarmful = WEATHER_EVENTS[event.name].kind === "threat";
  const item = getKeys(WEATHER_ITEM_EVENTS).find(
    (item) => WEATHER_ITEM_EVENTS[item] === event.name,
  );
  if (!isHarmful || !item) return { effect };

  if (label?.labelType === "danger") {
    return { effect, protection: { name: item, isProtected: false } };
  }
  const byItem =
    !isCoveredByGuardian(game, event) &&
    !!getWeatherItemCover({ game, item, events, now });
  const guardian = getSeasonGuardian(event.startAt);
  return {
    effect,
    protection: {
      name: byItem || !guardian ? item : guardian,
      isProtected: true,
    },
  };
}

/**
 * Everything happening right now, the biggest news first. Something that has
 * already ended is never in here, so it is never announced late.
 */
export function getLiveAnnouncements({
  game,
  auction,
  now,
}: {
  game: GameState;
  auction: Auction | undefined;
  now: number;
}): Announcement[] {
  // Still on the tutorial island: none of this is open to them yet.
  if (game.island.type === "basic") return [];

  const live: Announcement[] = [];

  if (isOn(NEW_YEARS_DAY)(now)) {
    live.push({ kind: "newYear", id: `${NEW_YEARS_DAY.startAt}` });
  }

  const chapter = getNewChapter(now);
  if (chapter) live.push({ kind: "chapter", id: chapter, chapter });

  if (auction && isOn(auction)(now)) {
    live.push({ kind: "auction", id: auction.auctionId, auction });
  }

  const island = game.floatingIsland.schedule.find((visit) => isOn(visit)(now));
  if (island) live.push({ kind: "loveIsland", id: `${island.startAt}` });

  const stream = getStream(now);
  if (stream && isOn(stream)(now)) {
    live.push({ kind: "stream", id: `${stream.startAt}` });
  }

  const { season, startedAt } = game.season;
  if (isNewTemperateSeason(game)) {
    live.push({ kind: "season", id: `${startedAt}`, season });
  }

  // After the season: a week's first weather starts along with it.
  live.push(...getLiveWeather(game, now));

  return live;
}

/** Weather is remembered by name: two kinds of it can be on at once. */
const storageKey = (announcement: Announcement) =>
  announcement.kind === "weather"
    ? `eventBanner.weather.${announcement.weather}`
    : `eventBanner.${announcement.kind}`;

/** One occurrence of one event. */
export const occurrenceKey = (announcement: Announcement) =>
  `${storageKey(announcement)}|${announcement.id}`;

/** Also kept in memory, for browsers that block storage. */
const seen = new Map<string, string>();

export function hasSeen(announcement: Announcement): boolean {
  const key = storageKey(announcement);
  if (seen.get(key) === announcement.id) return true;
  try {
    return localStorage.getItem(key) === announcement.id;
  } catch {
    return false;
  }
}

export function markSeen(announcement: Announcement) {
  const { kind, id } = announcement;
  const key = storageKey(announcement);
  seen.set(key, id);
  // The season keeps the marker it had before the other events joined it.
  if (kind === "season") setLastTemperateSeasonStartedAt(Number(id));
  try {
    localStorage.setItem(key, id);
  } catch {
    // Remembered for this session only.
  }
}
