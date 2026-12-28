import { getCurrentChapter } from "features/game/types/chapters";
import type { GameState } from "features/game/types/game";
import {
  WEATHER_EVENTS,
  type WeatherEventName,
} from "features/game/types/weather";
import {
  getWeatherImpact,
  type Announcement,
  type AnnouncementKind,
} from "./announcements";
import { getUpcomingAuction } from "./upcomingAuction";

/** What the dev hook plays: a kind of event, or a weather by its name. */
export type SampleName =
  | Exclude<AnnouncementKind, "weather">
  | WeatherEventName;

const isWeather = (name: SampleName): name is WeatherEventName =>
  name in WEATHER_EVENTS;

/** For the `__eventBanner` dev hook: an event as if it had just started. */
export function sampleAnnouncement(
  kind: SampleName,
  {
    game,
    now,
    isProtected,
  }: { game: GameState; now: number; isProtected?: boolean },
): Announcement {
  const id = "sample";
  if (isWeather(kind)) {
    const event = { name: kind, startAt: now, endAt: now + 1000 };
    // Read as if the forecast had it running now.
    const impact = getWeatherImpact(
      {
        ...game,
        weather: { overlays: [], ...game.weather, forecast: [event] },
      },
      event,
      now,
    );
    if (impact.protection && isProtected) {
      impact.protection = { ...impact.protection, isProtected };
      impact.effect = undefined;
    }
    return { kind: "weather", id, weather: kind, ...impact };
  }
  switch (kind) {
    case "chapter":
      return { kind, id, chapter: getCurrentChapter(now) };
    case "auction":
      return {
        kind,
        id,
        auction: getUpcomingAuction() ?? {
          auctionId: id,
          type: "collectible",
          collectible: "Sir Goldensnout",
          startAt: now,
          endAt: now,
          ingredients: {},
          sfl: 0,
          supply: 1,
          chapterLimit: 1,
        },
      };
    case "season":
      return { kind, id, season: game.season.season };
    case "newYear":
    case "loveIsland":
    case "stream":
      return { kind, id };
  }
}
