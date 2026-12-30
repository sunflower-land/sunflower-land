import type Decimal from "decimal.js-light";
import type {
  Dragonling,
  HatchedDragonling,
  IncubatingDragonling,
  LegendaryEgg,
} from "features/game/types/dragonlings";
import type {
  DragonEggName,
  EggTier,
} from "features/game/types/expeditionItems";

/** What the Terrarium popup shows. */
export type TerrariumContents = {
  dragonlings: HatchedDragonling[];
  /** In the dome, oldest first. */
  incubating: IncubatingDragonling[];
  /** Eggs that have not started. */
  eggs: Record<EggTier, number>;
};

type DragonlingRows = Record<string, Dragonling> | undefined;

/** Rows saved at the same moment still need one order. */
const byTime =
  <Row extends Dragonling>(time: (row: Row) => number) =>
  (a: Row, b: Row) =>
    time(a) - time(b) || a.id.localeCompare(b.id);

const getLegendaryEggs = (dragonlings: DragonlingRows) =>
  Object.values(dragonlings ?? {})
    .filter((row): row is LegendaryEgg => row.status === "egg")
    .sort(byTime(({ awardedAt }) => awardedAt));

/** The farm's Dragonling rows and Egg items, laid out for the popup. */
export function getTerrariumContents({
  dragonlings,
  eggs,
}: {
  dragonlings: DragonlingRows;
  eggs: Partial<Record<DragonEggName, Decimal>>;
}): TerrariumContents {
  const rows = Object.values(dragonlings ?? {});

  return {
    dragonlings: rows
      .filter((row): row is HatchedDragonling => row.status === "hatched")
      .sort(byTime(({ hatchedAt }) => hatchedAt)),
    incubating: rows
      .filter((row): row is IncubatingDragonling => row.status === "incubating")
      .sort(byTime(({ startedAt }) => startedAt)),
    eggs: {
      "Common Dragon Egg": eggs["Common Dragon Egg"]?.toNumber() ?? 0,
      "Rare Dragon Egg": eggs["Rare Dragon Egg"]?.toNumber() ?? 0,
      "Legendary Dragon Egg": getLegendaryEggs(dragonlings).length,
    },
  };
}

/**
 * What someone who can only look is shown: all that is in the cabinet, and
 * none of the Eggs that have not started.
 */
export const withoutUnstartedEggs = (
  contents: TerrariumContents,
): TerrariumContents => ({
  ...contents,
  eggs: {
    "Common Dragon Egg": 0,
    "Rare Dragon Egg": 0,
    "Legendary Dragon Egg": 0,
  },
});

export type IncubateEffect =
  | { type: "dragonling.incubated"; egg: DragonEggName }
  | { type: "dragonling.incubated"; dragonlingId: string };

/**
 * What to send to start an Egg of this tier. A Legendary Egg is named by its
 * row, the oldest first; undefined if there is none.
 */
export function getIncubateEffect(
  tier: EggTier,
  dragonlings: DragonlingRows,
): IncubateEffect | undefined {
  if (tier !== "Legendary Dragon Egg") {
    return { type: "dragonling.incubated", egg: tier };
  }

  const [oldest] = getLegendaryEggs(dragonlings);
  return oldest && { type: "dragonling.incubated", dragonlingId: oldest.id };
}
