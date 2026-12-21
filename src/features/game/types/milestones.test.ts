import { getEncyclopediaFish } from "features/island/hud/components/codex/lib/utils";
import { FISH_MILESTONES } from "./milestones";
import { getKeys } from "lib/object";
import type { FarmActivityName } from "./farmActivity";
import { FISH } from "./fishing";
import type { GameState } from "./game";
import { TEST_FARM } from "../lib/constants";

const withActivity = (farmActivity: GameState["farmActivity"]) => ({
  game: { ...TEST_FARM, farmActivity },
  now: Date.now(),
});

describe("fishMilestones", () => {
  it("Makes progress on Deep Sea Diver", () => {
    const totalFish = getEncyclopediaFish().length;

    const progress = FISH_MILESTONES["Deep Sea Diver"].percentageComplete(
      withActivity({
        "Anchovy Caught": 6,
        "Red Snapper Caught": 5,
        "Squid Caught": 2,
      }),
    );

    expect(progress).toBe((2 / totalFish) * 100);
  });

  it("Completes Deep Sea Diver", () => {
    const allCaught = getEncyclopediaFish().reduce(
      (acc, name) => ({ ...acc, [`${name} Caught`]: 5 }),
      {},
    );

    const progress = FISH_MILESTONES["Deep Sea Diver"].percentageComplete(
      withActivity(allCaught),
    );

    expect(progress).toBe(100);
  });

  it.each(getKeys(FISH_MILESTONES))("Completes %s", (milestone) => {
    const allCaught = getKeys(FISH).reduce(
      (acc, name) => ({ ...acc, [`${name} Caught`]: 100 }),
      {},
    );

    const progress = FISH_MILESTONES[milestone].percentageComplete(
      withActivity(allCaught),
    );

    expect(progress).toBe(100);
  });

  it("Allows Marine Marvel Master to be completed without Crimson Carp", () => {
    const allCaught = getKeys(FISH).reduce(
      (acc, name) => ({ ...acc, [`${name} Caught`]: 100 }),
      {} as Partial<Record<FarmActivityName, number>>,
    );

    delete allCaught["Crimson Carp Caught"];

    const progress = FISH_MILESTONES["Marine Marvel Master"].percentageComplete(
      withActivity(allCaught),
    );

    expect(progress).toBe(100);
  });

  it("Allows Marine Marvel Master to be completed without Kraken Tentacle", () => {
    const allCaught = getKeys(FISH).reduce(
      (acc, name) => ({ ...acc, [`${name} Caught`]: 100 }),
      {} as Partial<Record<FarmActivityName, number>>,
    );

    delete allCaught["Kraken Tentacle Caught"];

    const progress = FISH_MILESTONES["Marine Marvel Master"].percentageComplete(
      withActivity(allCaught),
    );

    expect(progress).toBe(100);
  });
});
