import { describe, expect, it } from "vite-plus/test";
import {
  getSupportedPlots,
  isPlotFertile,
} from "features/game/events/landExpansion/plant";
import type { Buildings, GameState } from "features/game/types/game";
import { getPlotRanks, isRankFertile } from "./plotFertility";

type Plot = GameState["crops"][string];

const plot = (createdAt: number, x?: number, y?: number) =>
  ({ createdAt, x, y }) as unknown as Plot;

const WELL: Buildings = {
  "Water Well": [
    { id: "1", coordinates: { x: 0, y: 0 }, createdAt: 0, readyAt: 0 },
  ],
};

describe("getPlotRanks", () => {
  it("ranks positioned plots by createdAt, 1-based", () => {
    const ranks = getPlotRanks({
      a: plot(30, 0, 0),
      b: plot(10, 1, 0),
      c: plot(20, 2, 0),
    });

    expect([...ranks.entries()]).toEqual([
      ["b", 1],
      ["c", 2],
      ["a", 3],
    ]);
  });

  it("leaves plots without coordinates unranked", () => {
    const ranks = getPlotRanks({ a: plot(10), b: plot(20, 1, 1) });

    expect(ranks.has("a")).toBe(false);
    expect(ranks.get("b")).toBe(1);
  });

  it("returns the same map for the same crops object", () => {
    const crops = { a: plot(1, 0, 0) };

    expect(getPlotRanks(crops)).toBe(getPlotRanks(crops));
  });

  it.each([
    { wellLevel: 1, buildings: {} },
    { wellLevel: 1, buildings: WELL },
    { wellLevel: 2, buildings: WELL },
    { wellLevel: 3, buildings: WELL },
  ])(
    "agrees with isPlotFertile for every plot (well $wellLevel)",
    ({ wellLevel, buildings }) => {
      // createdAt repeats (ties) and some plots have no coordinates; more
      // plots than any of these wells waters, so both sides of the cut show.
      const crops: GameState["crops"] = {};
      for (let i = 0; i < 60; i++) {
        const createdAt = (i * 7) % 11;
        crops[`p${i}`] =
          i % 9 === 0 ? plot(createdAt) : plot(createdAt, i % 10, i);
      }
      const args = {
        wellLevel,
        buildings,
        createdAt: 0,
        island: "basic" as const,
      };

      const expected = Object.keys(crops).map((id) =>
        isPlotFertile({ ...args, plotIndex: id, crops }),
      );
      const ranks = getPlotRanks(crops);
      const supported = getSupportedPlots(args);
      const actual = Object.keys(crops).map((id) =>
        isRankFertile(ranks, id, supported),
      );

      expect(actual).toEqual(expected);
      // Both answers occur, so the comparison means something.
      expect(new Set(actual)).toEqual(new Set([true, false]));
    },
  );
});
