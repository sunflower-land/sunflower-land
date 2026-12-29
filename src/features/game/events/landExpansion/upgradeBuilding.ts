import { assertBuildingNotDisabled } from "features/game/lib/weatherTornado";
import Decimal from "decimal.js-light";
import {
  getAscensionLevel,
  meetsLevelRequirement,
  type LevelRequirement,
} from "features/game/lib/level";
import type { AnimalBuildingType } from "features/game/types/animals";
import type { BuildingName } from "features/game/types/buildings";
import { trackFarmActivity } from "features/game/types/farmActivity";
import { getKeys } from "lib/object";
import type {
  GameState,
  InventoryItemName,
  UpgradableBuildingKey,
} from "features/game/types/game";
import { produce } from "immer";
import {
  FETCHES_BY_CATEGORY,
  type PetResourceName,
} from "features/game/types/pets";

export type UpgradeBuildingAction = {
  type: "building.upgraded";
  buildingType: UpgradableBuildingType;
};
export type UpgradableBuildingType = Extract<
  BuildingName,
  AnimalBuildingType | "Water Well" | "Pet House" | "Aging Shed" | "Terrarium"
>;

type Options = {
  state: Readonly<GameState>;
  action: UpgradeBuildingAction;
  createdAt?: number;
};

export type BuildingUpgradeCost = {
  coins: number;
  items: Partial<Record<InventoryItemName, Decimal>>;
  requiredLevel?: LevelRequirement;
  upgradeTime?: number;
};

export const isBuildingUpgradable = (
  name: BuildingName,
): name is UpgradableBuildingType => name in BUILDING_UPGRADES;

export const BUILDING_UPGRADES: Record<
  UpgradableBuildingType,
  Record<number, BuildingUpgradeCost>
> = {
  "Hen House": {
    // Default level
    1: {
      coins: 0,
      items: {},
    },
    2: {
      coins: 7500,
      items: {
        Wood: new Decimal(500),
        Iron: new Decimal(50),
        Gold: new Decimal(40),
        Crimstone: new Decimal(10),
      },
    },
    3: {
      coins: 50000,
      items: {
        Wood: new Decimal(2500),
        Iron: new Decimal(150),
        Gold: new Decimal(100),
        Crimstone: new Decimal(50),
        Oil: new Decimal(100),
      },
    },
  },
  Barn: {
    1: {
      coins: 0,
      items: {},
    },
    2: {
      coins: 10000,
      items: {
        Wood: new Decimal(1000),
        Iron: new Decimal(100),
        Gold: new Decimal(75),
        Crimstone: new Decimal(30),
      },
    },
    3: {
      coins: 75000,
      items: {
        Wood: new Decimal(5000),
        Iron: new Decimal(300),
        Gold: new Decimal(200),
        Crimstone: new Decimal(125),
        Oil: new Decimal(250),
      },
    },
  },
  // Priced per added slot (Bryn, 2026-10-21): each upgrade adds 3 Pigs where
  // the Hen House and Barn add 5, and a slot costs the midpoint of theirs -
  // Pigs are a more niche animal than the Barn's. Hen House / Barn increments
  // averaged, then x 3/5, coins rounded to the 500. Mud is the chapter's own
  // input on top; its quantities are unchanged.
  Pigpen: {
    1: {
      coins: 0,
      items: {},
    },
    2: {
      coins: 5000,
      items: {
        Wood: new Decimal(450),
        Iron: new Decimal(45),
        Gold: new Decimal(35),
        Crimstone: new Decimal(12),
        Mud: new Decimal(25),
      },
    },
    3: {
      coins: 37500,
      items: {
        Wood: new Decimal(2250),
        Iron: new Decimal(135),
        Gold: new Decimal(90),
        Crimstone: new Decimal(50),
        Oil: new Decimal(100),
        Mud: new Decimal(100),
      },
    },
  },
  "Water Well": {
    1: {
      coins: 0,
      items: {},
      requiredLevel: { ascension: 0, level: 2 },
    },
    2: {
      coins: 200,
      items: { Wood: new Decimal(5), Stone: new Decimal(2) },
      requiredLevel: { ascension: 0, level: 4 },
      upgradeTime: 1000 * 60 * 60,
    },
    3: {
      coins: 400,
      items: { Wood: new Decimal(5), Stone: new Decimal(5) },
      requiredLevel: { ascension: 0, level: 11 },
      upgradeTime: 1000 * 60 * 60 * 2,
    },
    4: {
      coins: 800,
      items: { Wood: new Decimal(10), Stone: new Decimal(10) },
      requiredLevel: { ascension: 0, level: 15 },
      upgradeTime: 1000 * 60 * 60 * 4,
    },
  },
  "Pet House": {
    1: {
      coins: 5000,
      items: {
        Wood: new Decimal(200),
        Stone: new Decimal(100),
      },
    },
    2: {
      coins: 0,
      items: {
        ...Object.values(FETCHES_BY_CATEGORY).reduce<
          Partial<Record<PetResourceName, Decimal>>
        >((acc, category) => {
          acc[category] = new Decimal(1);
          return acc;
        }, {}),
        Acorn: new Decimal(10),
        Wood: new Decimal(250),
      },
    },
    3: {
      coins: 0,
      items: {
        ...Object.values(FETCHES_BY_CATEGORY).reduce<
          Partial<Record<PetResourceName, Decimal>>
        >((acc, category) => {
          acc[category] = new Decimal(5);
          return acc;
        }, {}),
        Moonfur: new Decimal(10),
        Acorn: new Decimal(25),
        Stone: new Decimal(200),
      },
    },
  },
  "Aging Shed": {
    1: {
      coins: 200,
      items: { Wood: new Decimal(30) },
    },
    2: {
      coins: 3_000,
      items: { Stone: new Decimal(100), Gold: new Decimal(20) },
    },
    3: {
      coins: 4_000,
      items: { Wood: new Decimal(500), Stone: new Decimal(500) },
    },
    4: {
      coins: 10_000,
      items: { Gold: new Decimal(100) },
    },
    5: {
      coins: 20_000,
      items: { Crimstone: new Decimal(10) },
    },
    6: {
      coins: 100_000,
      items: {},
    },
  },
  // TODO: every cost here is a placeholder.
  Terrarium: {
    1: {
      coins: 0,
      items: {},
    },
    2: {
      coins: 0,
      items: { Wood: new Decimal(50), Stone: new Decimal(10) },
    },
    3: {
      coins: 0,
      items: { Wood: new Decimal(100), Stone: new Decimal(25) },
    },
    4: {
      coins: 0,
      items: { Wood: new Decimal(200), Stone: new Decimal(50) },
    },
    5: {
      coins: 0,
      items: { Wood: new Decimal(400), Stone: new Decimal(100) },
    },
  },
};

export const makeUpgradableBuildingKey = (
  buildingName: UpgradableBuildingType,
): UpgradableBuildingKey => {
  return buildingName
    .replace(/(?:^\w|[A-Z]|\b\w)/g, (word, index) => {
      return index === 0 ? word.toLowerCase() : word.toUpperCase();
    })
    .replace(/\s+/g, "") as UpgradableBuildingKey;
};

export function getMaxBuildingUpgradeLevel(
  upgrades: Record<number, BuildingUpgradeCost>,
): number {
  return Math.max(1, ...getKeys(upgrades).map(Number));
}

export function upgradeBuilding({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (copy) => {
    const { buildings, bumpkin } = copy;
    const { buildingType } = action;
    const { experience } = bumpkin;

    if (!buildings[buildingType]) {
      throw new Error("Building not found");
    }

    assertBuildingNotDisabled({
      game: copy,
      name: buildingType,
      now: createdAt,
    });

    const isBuilt = buildings[buildingType].some(
      ({ readyAt }) => (readyAt ?? 0) <= createdAt,
    );

    if (!isBuilt) {
      throw new Error("Building is still under construction");
    }

    const buildingKey = makeUpgradableBuildingKey(buildingType);

    const building = copy[buildingKey];

    // Not every farm has a Terrarium field.
    if (!building) {
      throw new Error(`${buildingType} is not available`);
    }

    const upgrades = BUILDING_UPGRADES[buildingType];

    if (building.level >= getMaxBuildingUpgradeLevel(upgrades)) {
      throw new Error("Building is at max level");
    }

    if (building.upgradeReadyAt && building.upgradeReadyAt > createdAt) {
      throw new Error("Building is still under upgrade");
    }

    const currentLevel = getAscensionLevel({
      experience,
      ascensionLevel: copy.island.ascensionLevel ?? 0,
    });

    const nextLevel = building.level + 1;
    const upgradeCost = upgrades[nextLevel];

    if (
      upgradeCost.requiredLevel &&
      !meetsLevelRequirement(currentLevel, upgradeCost.requiredLevel)
    ) {
      throw new Error("Insufficient level for upgrade");
    }

    if (state.coins < upgradeCost.coins) {
      throw new Error("Insufficient coins for upgrade");
    }

    const items = getKeys(upgradeCost.items);

    items.forEach((itemName) => {
      const requiredAmount = upgradeCost.items[itemName] ?? new Decimal(0);
      const playerAmount = copy.inventory[itemName] || new Decimal(0);

      if (playerAmount.lt(requiredAmount)) {
        throw new Error(`Insufficient ${itemName} for upgrade`);
      }

      copy.inventory[itemName] = playerAmount.minus(requiredAmount);
    });

    // Deduct coins
    copy.coins -= upgradeCost.coins;

    copy.farmActivity = trackFarmActivity(
      "Coins Spent",
      copy.farmActivity,
      new Decimal(upgradeCost.coins),
    );

    // Upgrade building level
    building.level = nextLevel;

    // Set readyAt
    if (upgradeCost.upgradeTime) {
      building.upgradeReadyAt = createdAt + upgradeCost.upgradeTime;
      building.upgradedAt = createdAt;
    }

    return copy;
  });
}
