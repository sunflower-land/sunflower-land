import { describe, expect, it } from "vite-plus/test";
import { BUILDING_UPGRADES } from "features/game/events/landExpansion/upgradeBuilding";
import {
  getTerrariumCapacity,
  getTerrariumIncubatorSlots,
  TERRARIUM_LEVELS,
} from "./terrariumLevels";

describe("terrariumLevels", () => {
  it.each([
    [1, 2, 1],
    [2, 3, 1],
    [3, 4, 2],
    [4, 5, 2],
    [5, 6, 2],
  ])(
    "gives level %i a capacity of %i and %i incubator slots",
    (level, capacity, incubatorSlots) => {
      expect(getTerrariumCapacity(level)).toBe(capacity);
      expect(getTerrariumIncubatorSlots(level)).toBe(incubatorSlots);
    },
  );

  it("has five levels, one for each upgrade cost", () => {
    const levels = ["1", "2", "3", "4", "5"];

    expect(Object.keys(TERRARIUM_LEVELS)).toEqual(levels);
    expect(Object.keys(BUILDING_UPGRADES.Terrarium)).toEqual(levels);
  });

  it("never gives more than 6 spaces or 2 incubator slots", () => {
    Object.values(TERRARIUM_LEVELS).forEach(({ capacity, incubatorSlots }) => {
      expect(capacity).toBeLessThanOrEqual(6);
      expect(incubatorSlots).toBeLessThanOrEqual(2);
    });
  });

  it("never gives less at a higher level", () => {
    const levels = Object.values(TERRARIUM_LEVELS);

    levels.slice(1).forEach(({ capacity, incubatorSlots }, index) => {
      expect(capacity).toBeGreaterThanOrEqual(levels[index].capacity);
      expect(incubatorSlots).toBeGreaterThanOrEqual(
        levels[index].incubatorSlots,
      );
    });
  });
});
