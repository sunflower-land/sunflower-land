import { describe, expect, it } from "vite-plus/test";
import type { HatchedDragonling } from "features/game/types/dragonlings";
import type { DragonlingTraitId } from "features/game/types/dragonlingTraits";
import type { EggTier } from "features/game/types/expeditionItems";
import { getDropRefusal } from "./dropRefusal";

const TRAITS: DragonlingTraitId[] = [
  "sandscale",
  "fanged",
  "leafy",
  "horned",
  "spiny",
  "speckled",
];

const dragonling = (
  id: string,
  eggTier: EggTier,
  traitCount: number,
): HatchedDragonling => ({
  id,
  farmId: 1,
  eggTier,
  status: "hatched",
  startedAt: 0,
  readyAt: 0,
  hatchedAt: 0,
  name: id,
  traits: TRAITS.slice(0, traitCount).map((id) => ({ id, rank: 1 })),
  visual: { colours: { head: "63c74d", wings: "8b9bb4", horns: "e8b796" } },
  experience: 0,
  level: traitCount,
});

const merge = (dragged: HatchedDragonling, receiver: HatchedDragonling) =>
  getDropRefusal({
    dragged: { type: "dragonling", dragonling: dragged },
    receiver,
  });

const feed = (tier: EggTier, receiver: HatchedDragonling) =>
  getDropRefusal({ dragged: { type: "egg", tier }, receiver });

describe("getDropRefusal", () => {
  describe("feeding an Egg", () => {
    it.each<EggTier>([
      "Common Dragon Egg",
      "Rare Dragon Egg",
      "Legendary Dragon Egg",
    ])("lets a %s feed a Dragonling of any tier", (tier) => {
      expect(feed(tier, dragonling("a", "Common Dragon Egg", 5))).toBe(
        undefined,
      );
      expect(feed(tier, dragonling("a", "Legendary Dragon Egg", 5))).toBe(
        undefined,
      );
    });

    it("refuses a Dragonling with 6 traits", () => {
      expect(
        feed("Common Dragon Egg", dragonling("a", "Common Dragon Egg", 6)),
      ).toBe("fullTraits");
    });
  });

  describe("merging a Dragonling", () => {
    it.each<[EggTier, EggTier]>([
      ["Common Dragon Egg", "Common Dragon Egg"],
      ["Legendary Dragon Egg", "Legendary Dragon Egg"],
      ["Common Dragon Egg", "Rare Dragon Egg"],
      ["Common Dragon Egg", "Legendary Dragon Egg"],
      ["Rare Dragon Egg", "Legendary Dragon Egg"],
    ])("lets a %s donor into a %s receiver", (donor, receiver) => {
      expect(
        merge(dragonling("a", donor, 1), dragonling("b", receiver, 5)),
      ).toBe(undefined);
    });

    it.each<[EggTier, EggTier]>([
      ["Rare Dragon Egg", "Common Dragon Egg"],
      ["Legendary Dragon Egg", "Common Dragon Egg"],
      ["Legendary Dragon Egg", "Rare Dragon Egg"],
    ])("refuses a %s donor into a %s receiver", (donor, receiver) => {
      expect(
        merge(dragonling("a", donor, 1), dragonling("b", receiver, 1)),
      ).toBe("higherTier");
    });

    it("refuses a receiver with 6 traits", () => {
      expect(
        merge(
          dragonling("a", "Common Dragon Egg", 1),
          dragonling("b", "Common Dragon Egg", 6),
        ),
      ).toBe("fullTraits");
    });

    it("lets a Dragonling with 6 traits be the donor", () => {
      expect(
        merge(
          dragonling("a", "Common Dragon Egg", 6),
          dragonling("b", "Common Dragon Egg", 1),
        ),
      ).toBe(undefined);
    });

    it("refuses a Dragonling onto itself, whatever its traits", () => {
      const full = dragonling("a", "Common Dragon Egg", 6);
      expect(merge(full, { ...full })).toBe("self");
    });
  });
});
