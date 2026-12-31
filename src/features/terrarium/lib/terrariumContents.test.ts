import Decimal from "decimal.js-light";
import { describe, expect, it } from "vite-plus/test";
import type {
  Dragonling,
  HatchedDragonling,
  IncubatingDragonling,
  LegendaryEgg,
} from "features/game/types/dragonlings";
import {
  getIncubateEffect,
  getTerrariumContents,
  withoutUnstartedEggs,
} from "./terrariumContents";

const FARM_ID = 7;

const legendaryEgg = (id: string, awardedAt: number): LegendaryEgg => ({
  id,
  farmId: FARM_ID,
  status: "egg",
  eggTier: "Legendary Dragon Egg",
  awardedAt,
});

const incubating = (
  id: string,
  startedAt: number,
  eggTier: IncubatingDragonling["eggTier"] = "Common Dragon Egg",
): IncubatingDragonling => ({
  id,
  farmId: FARM_ID,
  status: "incubating",
  eggTier,
  startedAt,
  readyAt: startedAt + 1000,
});

const hatched = (id: string, hatchedAt: number): HatchedDragonling => ({
  id,
  farmId: FARM_ID,
  status: "hatched",
  eggTier: "Rare Dragon Egg",
  startedAt: 0,
  readyAt: hatchedAt,
  hatchedAt,
  name: id,
  traits: [],
  visual: { colours: { head: "63c74d", wings: "8b9bb4", horns: "e8b796" } },
  experience: 0,
  level: 1,
});

const byId = (...rows: Dragonling[]) =>
  Object.fromEntries(rows.map((row) => [row.id, row]));

describe("getTerrariumContents", () => {
  it("is empty for a farm with nothing", () => {
    expect(getTerrariumContents({ dragonlings: undefined, eggs: {} })).toEqual({
      dragonlings: [],
      incubating: [],
      eggs: {
        "Common Dragon Egg": 0,
        "Rare Dragon Egg": 0,
        "Legendary Dragon Egg": 0,
      },
    });
  });

  it("counts Common and Rare Eggs from the items, and Legendary Eggs from the rows", () => {
    const { eggs } = getTerrariumContents({
      dragonlings: byId(
        legendaryEgg("a", 1),
        legendaryEgg("b", 2),
        incubating("c", 3, "Legendary Dragon Egg"),
      ),
      eggs: {
        "Common Dragon Egg": new Decimal(4),
        "Rare Dragon Egg": new Decimal(1),
      },
    });

    expect(eggs).toEqual({
      "Common Dragon Egg": 4,
      "Rare Dragon Egg": 1,
      "Legendary Dragon Egg": 2,
    });
  });

  it("splits the rows by status, and leaves Eggs that have not started out of both", () => {
    const contents = getTerrariumContents({
      dragonlings: byId(
        legendaryEgg("egg", 1),
        incubating("dome", 2),
        hatched("out", 3),
      ),
      eggs: {},
    });

    expect(contents.incubating.map(({ id }) => id)).toEqual(["dome"]);
    expect(contents.dragonlings.map(({ id }) => id)).toEqual(["out"]);
  });

  it("puts the Egg that started first on the left of the dome", () => {
    const { incubating: inDome } = getTerrariumContents({
      dragonlings: byId(incubating("later", 200), incubating("earlier", 100)),
      eggs: {},
    });

    expect(inDome.map(({ id }) => id)).toEqual(["earlier", "later"]);
  });

  it("keeps Eggs that started at the same moment in one order", () => {
    const { incubating: inDome } = getTerrariumContents({
      dragonlings: byId(incubating("b", 100), incubating("a", 100)),
      eggs: {},
    });

    expect(inDome.map(({ id }) => id)).toEqual(["a", "b"]);
  });

  it("lists Dragonlings by when they hatched, oldest first", () => {
    const { dragonlings } = getTerrariumContents({
      dragonlings: byId(hatched("third", 30), hatched("first", 10), {
        ...hatched("second", 20),
      }),
      eggs: {},
    });

    expect(dragonlings.map(({ id }) => id)).toEqual([
      "first",
      "second",
      "third",
    ]);
  });
});

describe("getIncubateEffect", () => {
  it("names a Common or Rare Egg by its item", () => {
    expect(getIncubateEffect("Common Dragon Egg", undefined)).toEqual({
      type: "dragonling.incubated",
      egg: "Common Dragon Egg",
    });
    expect(
      getIncubateEffect("Rare Dragon Egg", byId(legendaryEgg("a", 1))),
    ).toEqual({ type: "dragonling.incubated", egg: "Rare Dragon Egg" });
  });

  it("names the Legendary Egg that was awarded first by its id", () => {
    expect(
      getIncubateEffect(
        "Legendary Dragon Egg",
        byId(
          legendaryEgg("newer", 500),
          legendaryEgg("oldest", 100),
          legendaryEgg("middle", 300),
        ),
      ),
    ).toEqual({ type: "dragonling.incubated", dragonlingId: "oldest" });
  });

  it("skips Legendary rows that are no longer Eggs", () => {
    expect(
      getIncubateEffect(
        "Legendary Dragon Egg",
        byId(
          incubating("started", 1, "Legendary Dragon Egg"),
          hatched("out", 2),
          legendaryEgg("egg", 900),
        ),
      ),
    ).toEqual({ type: "dragonling.incubated", dragonlingId: "egg" });
  });

  it("has nothing to send without a Legendary Egg", () => {
    expect(getIncubateEffect("Legendary Dragon Egg", undefined)).toBe(
      undefined,
    );
    expect(
      getIncubateEffect(
        "Legendary Dragon Egg",
        byId(incubating("started", 1, "Legendary Dragon Egg")),
      ),
    ).toBe(undefined);
  });
});

describe("withoutUnstartedEggs", () => {
  it("keeps what is in the cabinet and drops every unstarted Egg", () => {
    const contents = getTerrariumContents({
      dragonlings: byId(
        legendaryEgg("egg", 1),
        incubating("started", 2),
        hatched("out", 3),
      ),
      eggs: {
        "Common Dragon Egg": new Decimal(4),
        "Rare Dragon Egg": new Decimal(2),
      },
    });

    expect(withoutUnstartedEggs(contents)).toEqual({
      dragonlings: [hatched("out", 3)],
      incubating: [incubating("started", 2)],
      eggs: {
        "Common Dragon Egg": 0,
        "Rare Dragon Egg": 0,
        "Legendary Dragon Egg": 0,
      },
    });
  });
});
