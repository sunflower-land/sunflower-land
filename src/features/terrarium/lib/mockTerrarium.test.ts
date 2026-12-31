import { describe, expect, it } from "vite-plus/test";
import mossDragonling from "assets/terrarium/dragonling_moss.png";
import type { HatchedDragonling } from "features/game/types/dragonlings";
import { getDragonlingArt, getMockTerrarium } from "./mockTerrarium";

describe("getDragonlingArt", () => {
  it("gives each sample Dragonling an image of its own", () => {
    const art = getMockTerrarium(1, 4).dragonlings.map(getDragonlingArt);

    expect(art).toHaveLength(4);
    expect(new Set(art).size).toBe(4);
    art.forEach((image) => expect(image).toEqual(expect.any(String)));
  });

  it("falls back to one image for a look it does not know", () => {
    const [sample] = getMockTerrarium(1, 4).dragonlings;
    const colours = { head: "124e89", wings: "3e8948", horns: "c0cbdc" };

    expect(getDragonlingArt({ ...sample, visual: { colours } })).toBe(
      mossDragonling,
    );
  });

  it("falls back for a look saved in an older shape", () => {
    const [sample] = getMockTerrarium(1, 4).dragonlings;
    const visual = { sprite: "whole", colourway: "moss" };

    expect(
      getDragonlingArt({ ...sample, visual } as unknown as HatchedDragonling),
    ).toBe(mossDragonling);
  });
});
