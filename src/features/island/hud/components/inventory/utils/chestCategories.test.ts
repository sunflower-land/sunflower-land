import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { TEST_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { COLLECTIBLE_BUFF_LABELS } from "features/game/types/collectibleItemBuffs";
import { WEATHER_ITEM_RECIPES } from "features/game/types/weatherItems";
import { getKeys } from "lib/object";
import { getChestCategories } from "./chestCategories";

describe("getChestCategories", () => {
  const state: GameState = { ...TEST_FARM };

  it("splits temporary boosts (totems, hourglasses, shrines) from permanent boosts", () => {
    const categories = getChestCategories(state, [
      "Basic Scarecrow",
      "Time Warp Totem",
      "Gourmet Hourglass",
      "Fox Shrine",
    ]);

    const boosts = categories.find((c) => c.id === "boosts");
    const temporaryBoosts = categories.find((c) => c.id === "temporaryBoosts");

    expect(boosts?.items).toEqual(["Basic Scarecrow"]);
    expect(temporaryBoosts?.items).toEqual(
      expect.arrayContaining([
        "Time Warp Totem",
        "Gourmet Hourglass",
        "Fox Shrine",
      ]),
    );
    expect(temporaryBoosts?.items).toHaveLength(3);
  });

  it("does not double-count temporary boosts under decorations or permanent boosts", () => {
    const categories = getChestCategories(state, ["Time Warp Totem"]);

    const boosts = categories.find((c) => c.id === "boosts");
    const decorations = categories.find((c) => c.id === "decorations");

    expect(boosts?.items).not.toContain("Time Warp Totem");
    expect(decorations?.items).not.toContain("Time Warp Totem");
  });

  it("returns an empty temporaryBoosts category when there are none", () => {
    const categories = getChestCategories(state, ["Basic Scarecrow"]);

    const temporaryBoosts = categories.find((c) => c.id === "temporaryBoosts");

    expect(temporaryBoosts?.items).toEqual([]);
  });

  it("groups letter tiles into their own category", () => {
    const categories = getChestCategories(state, [
      "Letter A Tile",
      "Letter F Tile",
      "Letter M Tile",
      "Basic Scarecrow",
    ]);

    const letterTiles = categories.find((c) => c.id === "letterTiles");
    const decorations = categories.find((c) => c.id === "decorations");

    expect(letterTiles?.items).toEqual(
      expect.arrayContaining([
        "Letter A Tile",
        "Letter F Tile",
        "Letter M Tile",
      ]),
    );
    expect(letterTiles?.items).toHaveLength(3);
    expect(decorations?.items).not.toContain("Letter A Tile");
  });

  it("groups Rarecrows (migrated and sunset rewards) into their own category", () => {
    const categories = getChestCategories(state, [
      "Fox Rarecrow",
      "Sparkle Halo Rarecrow",
      "Champion Rarecrow",
      "Basic Bear",
    ]);

    const rarecrows = categories.find((c) => c.id === "rarecrows");
    const decorations = categories.find((c) => c.id === "decorations");

    expect(rarecrows?.items).toEqual([
      "Fox Rarecrow",
      "Sparkle Halo Rarecrow",
      "Champion Rarecrow",
    ]);
    expect(decorations?.items).toEqual(["Basic Bear"]);
  });

  it("groups the crafted weather items with Weather Items, not Decorations", () => {
    const weatherItemNames = getKeys(WEATHER_ITEM_RECIPES);

    const categories = getChestCategories(state, [
      ...weatherItemNames,
      "Tornado Pinwheel",
      "Basic Bear",
    ]);

    const weatherItems = categories.find((c) => c.id === "weatherItems");
    const decorations = categories.find((c) => c.id === "decorations");

    expect(weatherItems?.items).toEqual([
      ...weatherItemNames,
      "Tornado Pinwheel",
    ]);
    expect(decorations?.items).toEqual(["Basic Bear"]);
  });

  describe("when a weather item has a boost", () => {
    const original = COLLECTIBLE_BUFF_LABELS.Sandbag;

    beforeEach(() => {
      COLLECTIBLE_BUFF_LABELS.Sandbag =
        COLLECTIBLE_BUFF_LABELS["Basic Scarecrow"];
    });

    afterEach(() => {
      if (original) {
        COLLECTIBLE_BUFF_LABELS.Sandbag = original;
      } else {
        delete COLLECTIBLE_BUFF_LABELS.Sandbag;
      }
    });

    it("lists it only under Weather Items, not Boosts", () => {
      const categories = getChestCategories(state, ["Sandbag"]);

      const weatherItems = categories.find((c) => c.id === "weatherItems");
      const boosts = categories.find((c) => c.id === "boosts");
      const temporaryBoosts = categories.find(
        (c) => c.id === "temporaryBoosts",
      );

      expect(weatherItems?.items).toEqual(["Sandbag"]);
      expect(boosts?.items).toEqual([]);
      expect(temporaryBoosts?.items).toEqual([]);
    });
  });
});
