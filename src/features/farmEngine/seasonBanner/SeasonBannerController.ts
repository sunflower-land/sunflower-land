import type { MachineState } from "features/game/lib/gameMachine";
import type { TemperateSeasonName } from "features/game/types/game";
import {
  isNewTemperateSeason,
  setLastTemperateSeasonStartedAt,
} from "features/game/lib/temperateSeason";
import { openModals } from "components/ui/openModals";
import type { GameBridge } from "../bridge/GameBridge";
import { devHooksEnabled, nextSceneKey } from "../core/engineHost";
import type { FarmScene } from "../scenes/FarmScene";
import { SeasonBannerScene } from "./SeasonBannerScene";

/**
 * The farm must have been in the player's hands for this long first, so the
 * banner never lands between two of the boot's announcement modals.
 */
const QUIET_MS = 700;

type DevHooks = {
  __seasonBanner?: (season?: TemperateSeasonName) => void;
};

/** Nothing else is being announced or edited: the player is just farming. */
const _isFarming = (state: MachineState) =>
  state.context.visitorId === undefined &&
  (state.matches("playing") || state.matches("autosaving"));

/**
 * Plays the season announcement over the farm, once per season, the first
 * time the player has the farm to themselves.
 */
export class SeasonBannerController {
  private banner: SeasonBannerScene | undefined;
  private quietMs = 0;
  /** The check reads storage, so it runs per season change, not per frame. */
  private pending: boolean;
  private readonly unsubscribe: () => void;
  private readonly devHook: DevHooks["__seasonBanner"];

  constructor(
    private readonly scene: FarmScene,
    private readonly bridge: GameBridge,
  ) {
    const isNew = () =>
      bridge.select((state) => isNewTemperateSeason(state.context.state));
    this.pending = isNew();
    this.unsubscribe = bridge.subscribe(
      (state) => state.context.state.season.startedAt,
      () => (this.pending = isNew()),
    );
    if (devHooksEnabled()) {
      // __seasonBanner("winter") in the console replays it for any season.
      this.devHook = (season = this.season().season) => this.play(season);
      (window as DevHooks).__seasonBanner = this.devHook;
    }
  }

  private season() {
    return this.bridge.select((state) => state.context.state.season);
  }

  get playing() {
    return !!this.banner;
  }

  update(delta: number) {
    if (!this.pending) return;
    const clear =
      this.scene.shown &&
      openModals.get() === 0 &&
      !this.bridge.modalOpen.get() &&
      this.bridge.select(_isFarming);
    this.quietMs = clear ? this.quietMs + delta : 0;
    if (this.quietMs < QUIET_MS) return;

    this.pending = false;
    const { season, startedAt } = this.season();
    setLastTemperateSeasonStartedAt(startedAt);
    this.play(season);
  }

  private play(season: TemperateSeasonName) {
    this.stop();
    const banner = new SeasonBannerScene(
      nextSceneKey("season-banner"),
      season,
      !this.bridge.ui.get().showAnimations,
      () => {
        if (this.banner === banner) this.stop();
      },
    );
    this.banner = banner;
    const { game } = this.scene;
    // Added last, so it draws over the farm.
    game.scene.add(banner.sys.settings.key, banner, true);
  }

  /** Take the banner off the screen now (it ended, or the farm is leaving). */
  stop() {
    const { banner } = this;
    if (!banner) return;
    this.banner = undefined;
    banner.finish();
    // Deferred by the scene manager to the end of the frame.
    this.scene.game.scene.remove(banner.sys.settings.key);
  }

  destroy() {
    this.unsubscribe();
    this.stop();
    const hooks = window as DevHooks;
    if (hooks.__seasonBanner === this.devHook) delete hooks.__seasonBanner;
  }
}
