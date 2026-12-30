import { describe, expect, it } from "vite-plus/test";
import {
  DRAGONLING_TRAITS,
  DRAGONLING_TRAIT_PLACES,
  DRAGONLING_TRAIT_RANKS,
  DRAGONLING_TRAIT_RARITIES,
  MAX_DRAGONLING_TRAITS,
} from "./dragonlingTraits";

describe("dragonlingTraits", () => {
  it.each([
    ["sandscale", "Sandscale", "scaleColour", "Common"],
    ["frostscale", "Frostscale", "scaleColour", "Common"],
    ["mossscale", "Mossscale", "scaleColour", "Common"],
    ["goldscale", "Goldscale", "scaleColour", "Rare"],
    ["silverscale", "Silverscale", "scaleColour", "Rare"],
    ["nightscale", "Nightscale", "scaleColour", "Legendary"],

    ["fanged", "Fanged", "mouth", "Common"],
    ["curious", "Curious", "mouth", "Common"],
    ["vociferous", "Vociferous", "mouth", "Rare"],
    ["wise", "Wise", "mouth", "Rare"],

    ["leafy", "Leafy", "wings", "Common"],
    ["clumsy", "Clumsy", "wings", "Common"],
    ["feathered", "Feathered", "wings", "Rare"],
    ["imperial", "Imperial", "wings", "Legendary"],

    ["horned", "Horned", "horns", "Common"],
    ["proud", "Proud", "horns", "Common"],
    ["stubborn", "Stubborn", "horns", "Rare"],
    ["mystic", "Mystic", "horns", "Rare"],
    ["crowned", "Crowned", "horns", "Legendary"],

    ["spiny", "Spiny", "tail", "Common"],
    ["curly", "Curly", "tail", "Common"],
    ["verdant", "Verdant", "tail", "Common"],
    ["sturdy", "Sturdy", "tail", "Rare"],
    ["cometborn", "Cometborn", "tail", "Legendary"],

    ["speckled", "Speckled", "mark", "Common"],
    ["striped", "Striped", "mark", "Common"],
    ["starlit", "Starlit", "mark", "Rare"],
    ["smoldering", "Smoldering", "mark", "Legendary"],
  ] as const)("has %s, with no effect", (id, name, place, rarity) => {
    expect(DRAGONLING_TRAITS[id]).toStrictEqual({ name, place, rarity });
  });

  it("has 28 traits", () => {
    expect(Object.keys(DRAGONLING_TRAITS)).toHaveLength(28);
  });

  it("has at least one trait for every place", () => {
    const places = Object.values(DRAGONLING_TRAITS).map(({ place }) => place);

    expect(new Set(places)).toEqual(new Set(DRAGONLING_TRAIT_PLACES));
  });

  it("allows six traits, one for each place", () => {
    expect(MAX_DRAGONLING_TRAITS).toBe(6);
    expect(DRAGONLING_TRAIT_PLACES).toEqual([
      "scaleColour",
      "mouth",
      "wings",
      "horns",
      "tail",
      "mark",
    ]);
  });

  it("orders the rarities from most common to rarest", () => {
    expect(DRAGONLING_TRAIT_RARITIES).toEqual(["Common", "Rare", "Legendary"]);
  });

  it("has four ranks", () => {
    expect(DRAGONLING_TRAIT_RANKS).toEqual([1, 2, 3, 4]);
  });
});
