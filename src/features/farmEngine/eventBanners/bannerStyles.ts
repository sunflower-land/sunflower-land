import type { Announcement } from "./announcements";
import type { ThemeName } from "./bannerTheme";
import type { EventBannerScene } from "./EventBannerScene";
import { auctionStyle } from "./playAuction";
import { chapterStyle } from "./playChapter";
import { loveIslandStyle } from "./playLoveIsland";
import { newYearStyle } from "./playNewYear";
import { seasonStyle } from "./playSeason";
import { streamStyle } from "./playStream";
import { weatherStyle } from "./playWeather";

/** How one announcement looks: what to load, and how it plays. */
export type BannerStyle = {
  theme: ThemeName;
  title: string;
  /** Small print, so its glyphs are in memory before anything is drawn. */
  captions: string[];
  /** Art over the title when [Settings > Animations] is off. */
  emblem: string;
  /** Shrink the emblem to this many art px; its own size if unset. */
  emblemSize?: number;
  /** It stays up until the player taps, so they can take it in (or a
   *  screenshot of it). Everything else leaves by itself. */
  waitsForTap?: boolean;
  /** Everything else `play` draws. */
  art: string[];
  /**
   * How far it spreads above and below the title's centre once settled, in
   * art px, so it stays whole on a short screen.
   */
  reach: { above: number; below: number };
  /** CSS px per art px, at most. The farm's own scale if unset. */
  maxScale?: number;
  /** Where the title sits on a screen `height` CSS px tall. */
  anchorY?: (height: number) => number;
  /** Plays the whole show this many times faster. 1 if unset. */
  speed?: number;
  /** Runs the show, and calls `scene.finish()` once it has left. */
  play: (scene: EventBannerScene) => void;
};

export function getBannerStyle(announcement: Announcement): BannerStyle {
  switch (announcement.kind) {
    case "newYear":
      return newYearStyle();
    case "chapter":
      return chapterStyle(announcement.chapter);
    case "auction":
      return auctionStyle(announcement.auction);
    case "loveIsland":
      return loveIslandStyle();
    case "stream":
      return streamStyle();
    case "season":
      return seasonStyle(announcement.season);
    case "weather":
      return weatherStyle(announcement.weather, announcement);
  }
}
