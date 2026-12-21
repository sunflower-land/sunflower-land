import type { GameState } from "features/game/types/game";

/**
 * The state branches the boost windows read besides the placed collectibles
 * [boostWindows.ts: Power Hour buffs, boost history, the calendar's
 * sunshower, the weather forecast, the Codex farm buff, and collectibles in the home and the
 * interior]. React recomputes its windows from the whole state on every
 * change; a renderer whose slice carries these re-syncs (and re-arms its
 * stage clocks and recovery deadlines) when any of them changes, without
 * re-syncing on every unrelated event.
 */
export type BoostSources = {
  home: GameState["home"];
  interior: GameState["interior"];
  buffs: GameState["buffs"];
  boostHistory: GameState["boostHistory"];
  calendar: GameState["calendar"];
  weather: GameState["weather"];
  /** When the Codex farm buff has been on. */
  codexBuffWindows?: NonNullable<GameState["codex"]>["buffWindows"];
};

export const selectBoostSources = (game: GameState): BoostSources => ({
  home: game.home,
  interior: game.interior,
  buffs: game.buffs,
  boostHistory: game.boostHistory,
  calendar: game.calendar,
  weather: game.weather,
  codexBuffWindows: game.codex?.buffWindows,
});

export const sameBoostSources = (a: BoostSources, b: BoostSources) =>
  a.home === b.home &&
  a.interior === b.interior &&
  a.buffs === b.buffs &&
  a.boostHistory === b.boostHistory &&
  a.calendar === b.calendar &&
  a.weather === b.weather &&
  a.codexBuffWindows === b.codexBuffWindows;
