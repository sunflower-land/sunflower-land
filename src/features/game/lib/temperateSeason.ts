import type { GameState } from "../types/game";

const host = window.location.host.replace(/^www\./, "");
const LOCAL_STORAGE_KEY = `season.${host}-${window.location.pathname}`;
const SEASON_TUTORIAL_KEY = `season-tutorial.${host}-${window.location.pathname}`;
/** For this session, where storage can't be read or a write to it failed. */
let lastStartedAt = 0;

export const getLastTemperateSeasonStartedAt = () => {
  try {
    return Math.max(
      Number(localStorage.getItem(LOCAL_STORAGE_KEY)),
      lastStartedAt,
    );
  } catch {
    return lastStartedAt;
  }
};

export const setLastTemperateSeasonStartedAt = (startedAt: number) => {
  lastStartedAt = startedAt;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, startedAt.toString());
  } catch {
    // Remembered for this session only.
  }
};

/** The season turned since this player was last told (never on arrival). */
export const isNewTemperateSeason = ({
  island,
  season,
}: Pick<GameState, "island" | "season">) =>
  island.type !== "basic" &&
  (island.upgradedAt ?? 0) < season.startedAt &&
  season.startedAt !== getLastTemperateSeasonStartedAt();

export const getHasReadTemperateSeasonTutorial = () => {
  return Boolean(localStorage.getItem(SEASON_TUTORIAL_KEY));
};

const SEASON_TUTORIAL_READ_EVENT = "season-tutorial-read";

export const setHasReadTemperateSeasonTutorial = () => {
  localStorage.setItem(SEASON_TUTORIAL_KEY, Date.now().toString());
  window.dispatchEvent(new Event(SEASON_TUTORIAL_READ_EVENT));
};

/** For `useSyncExternalStore`: the calendar's pulsing hand clears as soon as
 * any intro marks the tutorial read. */
export const subscribeTemperateSeasonTutorial = (onChange: () => void) => {
  window.addEventListener(SEASON_TUTORIAL_READ_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(SEASON_TUTORIAL_READ_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
};
