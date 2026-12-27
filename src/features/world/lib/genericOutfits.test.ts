import { describe, expect, it } from "vite-plus/test";
import { GENERIC_OUTFITS, genericOutfitFor } from "./genericOutfits";

describe("genericOutfitFor", () => {
  it("gives a farm the same look every time", () => {
    expect(genericOutfitFor(123)).toBe(genericOutfitFor(123));
  });

  it("spreads farms over every look", () => {
    const looks = new Set(
      Array.from({ length: 60 }, (_, i) => genericOutfitFor(1000 + i)),
    );
    expect(looks.size).toBe(GENERIC_OUTFITS.length);
  });

  it("has a look for a missing farm id", () => {
    expect(GENERIC_OUTFITS).toContain(genericOutfitFor(undefined));
  });
});
