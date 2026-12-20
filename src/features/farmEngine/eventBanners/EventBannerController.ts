import type { MachineState } from "features/game/lib/gameMachine";
import { openModals } from "components/ui/openModals";
import { devHooksEnabled, nextSceneKey } from "../core/engineHost";
import {
  getLiveAnnouncements,
  hasSeen,
  markSeen,
  occurrenceKey,
  type Announcement,
} from "./announcements";
import { getBannerStyle } from "./bannerStyles";
import { sampleAnnouncement, type SampleName } from "./sampleAnnouncement";
import { EventBannerScene } from "./EventBannerScene";
import { getUpcomingAuction } from "./upcomingAuction";
import { createBannerOverlay } from "./bannerOverlay";

/**
 * The game must have been in the player's hands for this long first, so a
 * banner never lands between two of the boot's announcement modals.
 */
const QUIET_MS = 700;
/** A breather between two banners, when several things are on at once. */
const BETWEEN_MS = 2500;
/** In plain sight this long, the player has had the chance to read it. */
const SEEN_AFTER_MS = 2200;
/** How often to look whether something has just started. */
const CHECK_MS = 1000;

type DevHooks = {
  __eventBanner?: (name?: SampleName, isProtected?: boolean) => void;
};

/** Nothing else is being announced or edited: the player is just playing. */
const _isPlaying = (state: MachineState) =>
  state.context.visitorId === undefined &&
  (state.matches("playing") || state.matches("autosaving"));

/**
 * Plays each live event's banner over a game, once per event, as soon as the
 * player has the game to themselves: on arrival for what is already on, or
 * the moment it starts for a player who is online.
 *
 * The farm's surfaces and the world each run one, so a banner shows wherever
 * the player is.
 */
export class EventBannerController {
  private banner: EventBannerScene | undefined;
  /** The canvas over the HUD that the banner plays on [bannerOverlay.ts]. */
  private overlay: ReturnType<typeof createBannerOverlay> | undefined;
  /** How long the banner has been up with no popup over it. */
  private visibleMs = 0;
  private acknowledge: (() => void) | undefined;
  private quietMs = 0;
  private sinceCheckMs = CHECK_MS;
  /** What has thrown, each logged once. Announcements in here are skipped. */
  private readonly failed = new Set<string>();
  private readonly devHook: DevHooks["__eventBanner"];

  constructor(
    private readonly host: {
      getState: () => MachineState;
      /** The game is on screen, with nothing of its own covering it. */
      isShown: () => boolean;
      showAnimations: () => boolean;
    },
  ) {
    if (devHooksEnabled()) {
      // __eventBanner("auction") or ("flood") in the console plays any.
      // __eventBanner("flood", true) shows a farm that is protected.
      this.devHook = (kind = "chapter", isProtected) =>
        this.play(
          sampleAnnouncement(kind, {
            game: host.getState().context.state,
            now: Date.now(),
            isProtected,
          }),
          true,
        );
      (window as DevHooks).__eventBanner = this.devHook;
    }
  }

  get playing() {
    return !!this.banner;
  }

  update(delta: number) {
    if (this.banner) {
      if (this.banner.showing && openModals.get() === 0) {
        this.visibleMs += delta;
      }
      // One that spent its time under a popup plays again after it.
      if (this.visibleMs >= SEEN_AFTER_MS) this.acknowledge?.();
      return;
    }
    const state = this.host.getState();
    const clear =
      this.host.isShown() && openModals.get() === 0 && _isPlaying(state);
    this.quietMs = clear ? this.quietMs + delta : Math.min(this.quietMs, 0);
    this.sinceCheckMs += delta;
    if (this.quietMs < QUIET_MS || this.sinceCheckMs < CHECK_MS) return;

    this.sinceCheckMs = 0;
    // Runs inside the game's own frame: a banner that can't be worked out
    // must not take the farm or the world down with it.
    let next: Announcement | undefined;
    try {
      next = this.live().find(
        (live) => !hasSeen(live) && !this.failed.has(occurrenceKey(live)),
      );
      if (next) this.play(next);
    } catch (error) {
      this.fail(next ? occurrenceKey(next) : "check", error);
    }
  }

  private fail(what: string, error: unknown) {
    if (this.failed.has(what)) return;
    this.failed.add(what);
    // eslint-disable-next-line no-console
    console.error(`[eventBanners] ${what} failed`, error);
  }

  private live() {
    return getLiveAnnouncements({
      game: this.host.getState().context.state,
      auction: getUpcomingAuction(),
      now: Date.now(),
    });
  }

  private play(announcement: Announcement, rehearsal = false) {
    this.stop();
    const acknowledge = () => {
      this.acknowledge = undefined;
      if (!rehearsal) markSeen(announcement);
    };
    const banner = new EventBannerScene(
      nextSceneKey("event-banner"),
      getBannerStyle(announcement),
      {
        still: !this.host.showAnimations(),
        refresh: () => {
          const current = rehearsal
            ? announcement
            : this.live().find(
                (live) => occurrenceKey(live) === occurrenceKey(announcement),
              );
          return current && getBannerStyle(current);
        },
        onFailed: (error) => this.fail(occurrenceKey(announcement), error),
        onDismissed: acknowledge,
        onDone: () => {
          if (this.banner === banner) this.stop();
        },
      },
    );
    this.banner = banner;
    this.visibleMs = 0;
    this.acknowledge = acknowledge;
    // Its own canvas, so it draws over the HUD as well as the game.
    this.overlay = createBannerOverlay();
    this.overlay.game.scene.add(banner.sys.settings.key, banner, true);
  }

  /** Take the banner off the screen now (it ended, or the game is leaving). */
  stop() {
    const { banner } = this;
    if (!banner) return;
    this.banner = undefined;
    // Cut short by a hop before it was seen, it plays again where they land.
    this.acknowledge = undefined;
    this.quietMs = -BETWEEN_MS;
    banner.finish();
    // Takes the banner's scene with it, at the end of the overlay's frame.
    this.overlay?.destroy();
    this.overlay = undefined;
  }

  destroy() {
    this.stop();
    const hooks = window as DevHooks;
    if (hooks.__eventBanner === this.devHook) delete hooks.__eventBanner;
  }
}
