import { describe, expect, it } from "vite-plus/test";
import { KNOWN_IDS } from "./index";
import { ITEM_DETAILS } from "./images";
import {
  DRAGON_EGGS,
  EXPEDITION_ITEMS,
  EXPEDITION_RESOURCES,
} from "./expeditionItems";
import { INVENTORY_RELEASES } from "./withdrawables";
import { getItemUnit } from "../lib/conversion";
import {
  TRADE_LIMITS,
  TRADE_MINIMUMS,
  isTradeResource,
} from "../actions/tradeLimits";
import { ITEM_TRADE_TYPES } from "features/marketplace/lib/getTradeType";

describe("expedition items", () => {
  it("lists the Eggs, rarest last, and the resource", () => {
    expect(DRAGON_EGGS).toEqual([
      "Common Dragon Egg",
      "Rare Dragon Egg",
      "Legendary Dragon Egg",
    ]);
    expect(EXPEDITION_RESOURCES).toEqual(["Expedition Relic"]);
    expect(EXPEDITION_ITEMS).toEqual([...DRAGON_EGGS, ...EXPEDITION_RESOURCES]);
  });

  it("gives each item its token id", () => {
    expect(KNOWN_IDS["Common Dragon Egg"]).toEqual(3308);
    expect(KNOWN_IDS["Rare Dragon Egg"]).toEqual(3309);
    expect(KNOWN_IDS["Legendary Dragon Egg"]).toEqual(3310);
    expect(KNOWN_IDS["Expedition Relic"]).toEqual(3311);
  });

  it("keeps every token id unique", () => {
    const ids = Object.values(KNOWN_IDS);
    expect(new Set(ids).size).toEqual(ids.length);
  });

  it.each(EXPEDITION_ITEMS)("registers %s with a name", (name) => {
    expect(ITEM_DETAILS[name].translatedName).toEqual(name);
    // A missing dictionary key comes back as the key itself.
    expect(ITEM_DETAILS[name].description).not.toMatch(/^description\./);
  });

  it.each(EXPEDITION_ITEMS)("stores %s with 18 decimals", (name) => {
    expect(getItemUnit(name)).toEqual("ether");
  });

  it.each(EXPEDITION_ITEMS)("gives %s the instant trade type", (name) => {
    expect(ITEM_TRADE_TYPES.collectibles[name]).toEqual("instant");
  });

  it.each(EXPEDITION_ITEMS)(
    "does not let %s be traded or withdrawn",
    (name) => {
      expect(isTradeResource(name)).toBe(false);
      expect(name in TRADE_LIMITS).toBe(false);
      expect(name in TRADE_MINIMUMS).toBe(false);
      expect(INVENTORY_RELEASES[name]).toBeUndefined();
    },
  );
});
