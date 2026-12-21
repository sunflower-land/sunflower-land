import {
  getAnimalBoostWindows,
  getCookingBoostWindows,
  getCraftingBoostWindows,
  getCropMachineBoostWindows,
  getCropPlotBoostWindows,
  getFlowerBoostWindows,
  getFruitBoostWindows,
  getGreenhouseBoostWindows,
  getMineBoostWindows,
  getOilBoostWindows,
  getTreeBoostWindows,
  computeReadyAt,
  isCodexBuffActive,
  type BoostWindow,
} from "./boostWindows";
import { INITIAL_FARM } from "./constants";
import type { GameState } from "../types/game";

const HOUR = 60 * 60 * 1000;
const now = new Date("2026-12-15T10:00:00Z").getTime();

const FARM: GameState = {
  ...INITIAL_FARM,
  collectibles: {},
  home: { collectibles: {} },
};
const LEGEND: GameState = {
  ...FARM,
  codex: { registered: {}, buffWindows: [{ from: now }] },
};

const ACTIVITIES: Record<string, (game: GameState) => BoostWindow[]> = {
  crops: getCropPlotBoostWindows,
  fruit: getFruitBoostWindows,
  flowers: getFlowerBoostWindows,
  trees: getTreeBoostWindows,
  stone: (game) => getMineBoostWindows(game, "Stone Rock"),
  gold: (game) => getMineBoostWindows(game, "Gold Rock"),
  crimstone: (game) => getMineBoostWindows(game, "Crimstone Rock"),
  oil: getOilBoostWindows,
  greenhouse: (game) => getGreenhouseBoostWindows(game, "Grape"),
  "crop machine": getCropMachineBoostWindows,
  pigs: (game) => getAnimalBoostWindows(game, "Pig"),
  cows: (game) => getAnimalBoostWindows(game, "Cow"),
  cooking: getCookingBoostWindows,
  crafting: getCraftingBoostWindows,
};

const readyAt = (game: GameState, activity: string, startedAt: number) =>
  computeReadyAt({
    startedAt,
    baseDurationMs: 10 * HOUR,
    windows: ACTIVITIES[activity](game),
  });

describe("Codex Legend farm buff", () => {
  it.each(Object.keys(ACTIVITIES))("speeds up %s by 25%", (activity) => {
    expect(readyAt(FARM, activity, now)).toBe(now + 10 * HOUR);
    // 10 hours of work at 1.25x takes 8 hours
    expect(readyAt(LEGEND, activity, now)).toBe(now + 8 * HOUR);
  });

  it("only counts from when it was claimed", () => {
    // 5 hours at normal speed, then 5 hours of work at 1.25x takes 4
    expect(readyAt(LEGEND, "crops", now - 5 * HOUR)).toBe(now + 4 * HOUR);
  });

  it("stops counting when the buff ends", () => {
    const paused: GameState = {
      ...FARM,
      codex: {
        registered: {},
        buffWindows: [{ from: now, to: now + 4 * HOUR }],
      },
    };
    // 4 hours at 1.25x does 5 hours of work, then 5 hours at normal speed
    expect(readyAt(paused, "crops", now)).toBe(now + 9 * HOUR);
    expect(isCodexBuffActive(paused, now + 4 * HOUR - 1)).toBe(true);
    expect(isCodexBuffActive(paused, now + 4 * HOUR)).toBe(false);
  });

  it("has no end while nothing new is coming", () => {
    const later = now + 5 * 365 * 24 * HOUR;
    expect(readyAt(LEGEND, "crops", later)).toBe(later + 8 * HOUR);
  });

  it.each(["Sunstone Rock", "Ascension Crystal"] as const)(
    "doesn't speed up the %s",
    (rock) => {
      expect(getMineBoostWindows(LEGEND, rock)).toEqual([]);
    },
  );
});
