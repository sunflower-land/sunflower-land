import type {
  Beehive,
  Beehives,
  BoostName,
  FlowerBeds,
  GameState,
} from "../types/game";
import {
  isCollectibleBuilt,
  isTemporaryCollectibleActive,
} from "./collectibleBuilt";
import { getKeys } from "lib/object";
import { getFlowerReadyAt as getFlowerBedReadyAt } from "./flowerBedReadiness";
import { isWearableActive } from "./wearables";
import cloneDeep from "lodash.clonedeep";
import { updateBoostUsed } from "../types/updateBoostUsed";
import { SKILL_RANKS, getSkillLevel } from "../types/bumpkinSkills";
import Decimal from "decimal.js-light";
import { getWeatherEvents } from "./weatherItemCover";
import {
  getBeeMigrationHoney,
  getLureHoneyBonus,
  getWeatherHoneyBonus,
  getWeatherHoneyBoundaries,
  getWeatherHoneyFactor,
} from "./weatherHoney";
import { getLureTier } from "../types/weatherItems";

/**
 * updateBeehives runs on any event that changes the state for bees or flowers
 * e.g.
 * flowerBed.placed, flower.planted, flowerBed.removed
 * beehive.placed, beehive.harvested, beehive.removed
 *
 * The update forecasts and allocates flowers to beehives so that bees are able to
 * autonomously switch beehives and continue producing while the player is offline.
 */

const getHoneyProductionRate = (
  game: GameState,
  now: number,
): { rate: number; boostsUsed: { name: BoostName; value: string }[] } => {
  const { bumpkin } = game;
  let rate = new Decimal(1);
  const boostsUsed: { name: BoostName; value: string }[] = [];

  if (isCollectibleBuilt({ name: "Queen Bee", game })) {
    rate = rate.add(1);
    boostsUsed.push({ name: "Queen Bee", value: "+1" });
  }

  if (isWearableActive({ name: "Beekeeper Hat", game })) {
    rate = rate.add(0.2);
    boostsUsed.push({ name: "Beekeeper Hat", value: "+0.2" });
  }

  const hyperBeesLevel = getSkillLevel(bumpkin.skills, "Hyper Bees");
  if (hyperBeesLevel) {
    const bonus = SKILL_RANKS["Hyper Bees"].ranks[hyperBeesLevel - 1];
    rate = rate.add(bonus);
    boostsUsed.push({ name: "Hyper Bees", value: `+${bonus}` });
  }

  const floweryAbodeLevel = getSkillLevel(bumpkin.skills, "Flowery Abode");
  if (floweryAbodeLevel) {
    const bonus = SKILL_RANKS["Flowery Abode"].rate[floweryAbodeLevel - 1];
    rate = rate.add(bonus);
    boostsUsed.push({ name: "Flowery Abode", value: `+${bonus}` });
  }

  if (isTemporaryCollectibleActive({ name: "Bear Shrine", game, now })) {
    rate = rate.add(0.5);
    boostsUsed.push({ name: "Bear Shrine", value: "+0.5" });
  }

  return { rate: rate.toNumber(), boostsUsed };
};

/**
 * The honey rate at `at`: the boosts as they stand at `now`, plus the
 * weather's bonus at `at` (Bee Migration and the Wildflower Lure), all halved
 * during an unprotected Flood. The weather's part changes on its own at the
 * times `getWeatherHoneyBoundaries` lists.
 */
export const getHoneyRateAt = (
  game: GameState,
  now: number,
  at: number,
): { rate: number; boostsUsed: { name: BoostName; value: string }[] } => {
  const base = getHoneyProductionRate(game, now);
  const weather = getWeatherHoneyBonus({
    game,
    events: getWeatherEvents(game),
    at,
  });
  // An unprotected Flood halves the whole rate, as a final multiplier.
  const factor = getWeatherHoneyFactor({ game, at });
  if (weather.amount === 0 && factor === 1) return base;

  const honey = getBeeMigrationHoney(at, game);

  return {
    rate: new Decimal(base.rate).add(weather.amount).mul(factor).toNumber(),
    boostsUsed: [
      ...base.boostsUsed,
      ...weather.boostsUsed.map((name) =>
        name === "Wildflower Lure"
          ? {
              name,
              // The Lure's whole part, Blessed when the Guardian is out too.
              value: `+${getLureHoneyBonus({
                tier: getLureTier(game),
                blessed: weather.boostsUsed.length > 1,
                startAt: at,
                game,
              })}`,
            }
          : {
              // The Guardian's share of the event's own part (+1 vs +0.5);
              // its share of the Lure is already in the Lure's value.
              name,
              value: `+${new Decimal(honey.eventBlessed)
                .sub(honey.event)
                .toNumber()}`,
            },
      ),
    ],
  };
};

/** The first time after `at` the honey rate changes by itself, if any. */
const getNextHoneyRateChange = (
  game: GameState,
  at: number,
): number | undefined =>
  getWeatherHoneyBoundaries({
    game,
    events: getWeatherEvents(game),
    from: at,
  })[0];

export const DEFAULT_HONEY_PRODUCTION_TIME = 24 * 60 * 60 * 1000;

interface GetFlowerDetail {
  flowerId: string;
  beehives: Beehives;
  flowerBeds: FlowerBeds;
  game: GameState;
  createdAt: number;
}

interface GetBeehiveDetail {
  game: GameState;
  beehive: Beehive;
  createdAt: number;
}

interface CalculateFlowerDetails {
  beehives: Beehives;
  flowerBeds: FlowerBeds;
  game: GameState;
  createdAt: number;
}

interface CalculateHiveDetails {
  game: GameState;
  createdAt: number;
}

interface RemoveInactiveFlowers {
  beehives: Beehives;
  createdAt: number;
  flowers: FlowerBeds;
  game: GameState;
}

interface AttachFlowers {
  game: GameState;
  createdAt: number;
}

interface UpdateBeehives {
  game: GameState;
  createdAt: number;
}

type BeehiveDetail = {
  beehiveAvailableAt: number;
  /** Time left to fill the hive, at `rate`. */
  availableTime: number;
  rate: number;
};

type FlowerDetail = {
  flowerAvailableAt: number;
  availableTime: number;
};

export const getActiveBeehives = (beehives: Beehives): Beehives => {
  return Object.fromEntries(
    Object.entries(beehives).filter(
      ([, hive]) => hive.x !== undefined || hive.y !== undefined,
    ),
  );
};

const getActiveFlowerBeds = (flowerBeds: FlowerBeds): FlowerBeds => {
  return Object.fromEntries(
    Object.entries(flowerBeds).filter(
      ([, flowerBed]) => flowerBed.x !== undefined && flowerBed.y !== undefined,
    ),
  );
};

const getFlowerReadyAt = (
  flowerId: string,
  flowerBeds: FlowerBeds,
  game: GameState,
) => {
  const plantedFlower = flowerBeds[flowerId].flower;

  if (!plantedFlower) {
    return 0;
  }

  // Windowed flowers become ready earlier than plantedAt + base grow time, so the
  // hive must bound pollination by the windowed readyAt (getFlowerBedReadyAt falls
  // back to base time for legacy flowers).
  return getFlowerBedReadyAt(plantedFlower, game);
};

const updateProducedHoney = ({ game, createdAt }: UpdateBeehives) => {
  const stateCopy = cloneDeep(game);
  const { beehives, flowers } = stateCopy;

  // We only want to update the honey production for active beehives
  const activeBeehives = getActiveBeehives(beehives);

  // Update the honey production for each active beehive
  Object.entries(activeBeehives).forEach(([_id, hive]) => {
    const attachedFlowers = hive.flowers
      .slice()
      .sort((a, b) => a.attachedAt - b.attachedAt);

    attachedFlowers.forEach((attachedFlower) => {
      const plantedFlower = flowers.flowerBeds[attachedFlower.id].flower;

      if (!plantedFlower) {
        return;
      }

      const start = Math.max(hive.honey.updatedAt, attachedFlower.attachedAt);
      // Cap crediting at the flower's CURRENT (windowed) ready time: a boost placed
      // after the flower was attached can move its readiness earlier, so the stored
      // attachedUntil may over-run when the flower actually finished growing. Legacy
      // flowers are unaffected (getFlowerBedReadyAt returns the base-time value,
      // which is >= attachedUntil).
      const readyAt = getFlowerBedReadyAt(plantedFlower, game);
      const end = Math.min(createdAt, attachedFlower.attachedUntil, readyAt);

      // Prevent future dates
      const honey = Math.max(end - start, 0);

      const rate = attachedFlower.rate ?? 1;
      const totalHoney = honey * rate;
      hive.honey.produced += totalHoney;
    });

    hive.honey.updatedAt = createdAt;
  });

  return beehives;
};

const removeInactiveFlowers = ({
  beehives,
  flowers,
  game,
  createdAt,
}: RemoveInactiveFlowers) => {
  const beehivesCopy = cloneDeep(beehives);
  const activeBeehives = getActiveBeehives(beehivesCopy);
  const activeFlowerBeds = getActiveFlowerBeds(flowers);

  Object.values(activeBeehives).forEach((hive) => {
    hive.flowers = hive.flowers.filter((flower) => {
      const flowerDetails = activeFlowerBeds[flower.id];

      if (!flowerDetails || !flowerDetails.flower) return false;

      const flowerReadyAt = getFlowerBedReadyAt(flowerDetails.flower, game);
      const isFlowerReady = flowerReadyAt <= createdAt;

      if (isFlowerReady) return false;

      return flower.attachedAt <= createdAt && flower.attachedUntil > createdAt;
    });
  });

  return beehivesCopy;
};

const getFlowerDetail = ({
  flowerId,
  flowerBeds,
  beehives,
  game,
  createdAt,
}: GetFlowerDetail): FlowerDetail => {
  const attachments = getKeys(beehives).flatMap((beehiveId) =>
    beehives[beehiveId].flowers.map((flower) => ({
      beehiveId,
      flowerId: flower.id,
      attachedAt: flower.attachedAt,
      attachedUntil: flower.attachedUntil,
    })),
  );

  const flowerAttachment = attachments
    .filter((attachment) => attachment.flowerId === flowerId)
    .sort((a, b) => b.attachedAt - a.attachedAt)[0];

  const flowerReadyAt = getFlowerReadyAt(flowerId, flowerBeds, game);

  if (!flowerAttachment) {
    return {
      flowerAvailableAt: createdAt,
      availableTime: Math.max(0, flowerReadyAt - createdAt),
    };
  }

  return {
    flowerAvailableAt: flowerAttachment.attachedUntil,
    availableTime: Math.max(0, flowerReadyAt - flowerAttachment.attachedUntil),
  };
};

const calculateFlowerDetails = ({
  flowerBeds,
  beehives,
  game,
  createdAt,
}: CalculateFlowerDetails): Record<string, FlowerDetail> => {
  return getKeys(flowerBeds).reduce(
    (flowerDetails, flowerId) => ({
      ...flowerDetails,
      [flowerId]: getFlowerDetail({
        flowerId,
        flowerBeds,
        beehives,
        game,
        createdAt,
      }),
    }),
    {},
  );
};

const getBeehiveDetail = ({
  game,
  beehive,
  createdAt,
}: GetBeehiveDetail): BeehiveDetail => {
  const produced = beehive.flowers.reduce((honey, flower) => {
    const start = Math.max(beehive.honey.updatedAt, flower.attachedAt);
    const end = flower.attachedUntil;

    return honey + Math.max(end - start, 0) * (flower.rate ?? 1);
  }, beehive.honey.produced);

  const lastAttachment = beehive.flowers
    .slice()
    .sort((a, b) => b.attachedUntil - a.attachedUntil)[0];
  const beehiveAvailableAt = lastAttachment
    ? lastAttachment.attachedUntil
    : createdAt;
  const { rate } = getHoneyRateAt(game, createdAt, beehiveAvailableAt);

  return {
    beehiveAvailableAt,
    availableTime: Math.ceil((DEFAULT_HONEY_PRODUCTION_TIME - produced) / rate),
    rate,
  };
};

const calculateHiveDetails = ({
  game,
  createdAt,
}: CalculateHiveDetails): Record<string, BeehiveDetail> => {
  const activeBeehives = getActiveBeehives(game.beehives);

  return Object.keys(activeBeehives).reduce(
    (hiveDetails, beeHiveId) => ({
      ...hiveDetails,
      [beeHiveId]: getBeehiveDetail({
        game,
        beehive: game.beehives[beeHiveId],
        createdAt,
      }),
    }),
    {},
  );
};

const attachFlowers = ({ game, createdAt }: AttachFlowers) => {
  const stateCopy = cloneDeep(game);
  const { flowers, beehives } = stateCopy;

  const activeBeehives = getActiveBeehives(beehives);
  const activeFlowerBeds = getActiveFlowerBeds(flowers.flowerBeds);

  if (Object.keys(activeBeehives).length === 0) {
    return beehives;
  }

  const boostsUsed: { name: BoostName; value: string }[] = [];

  let flowerDetails = calculateFlowerDetails({
    beehives: activeBeehives,
    flowerBeds: activeFlowerBeds,
    game: stateCopy,
    createdAt,
  });

  let hiveDetails = calculateHiveDetails({
    game: stateCopy,
    createdAt,
  });

  // Set when an attachment was cut where the rate changes: the next round
  // carries on with the same flower and hive, as if it hadn't been cut.
  let carryOn: { flowerId: string; hiveId: string } | undefined;

  // oxlint-disable-next-line no-constant-condition
  while (true) {
    flowerDetails = Object.fromEntries(
      Object.entries(flowerDetails).filter(
        ([, flowerDetail]) => flowerDetail.availableTime > 0,
      ),
    );
    hiveDetails = Object.fromEntries(
      Object.entries(hiveDetails).filter(
        ([, hiveDetail]) => hiveDetail.availableTime > 0,
      ),
    );

    const carried =
      carryOn && flowerDetails[carryOn.flowerId] && hiveDetails[carryOn.hiveId]
        ? carryOn
        : undefined;

    const flower = carried
      ? ([carried.flowerId, flowerDetails[carried.flowerId]] as const)
      : Object.entries(flowerDetails).sort(
          (a, b) => a[1].flowerAvailableAt - b[1].flowerAvailableAt,
        )[0];

    const hive = carried
      ? ([carried.hiveId, hiveDetails[carried.hiveId]] as const)
      : Object.entries(hiveDetails).sort(
          (a, b) => a[1].beehiveAvailableAt - b[1].beehiveAvailableAt,
        )[0];

    // Nothing more to be done
    if (!flower || !hive) break;

    const [flowerId, flowerDetail] = flower;
    const [hiveId, hiveDetail] = hive;

    const attachedAt = Math.max(
      hiveDetail.beehiveAvailableAt,
      flowerDetail.flowerAvailableAt,
    );

    // A flower keeps growing while it waits for the hive: count its time left
    // from when the attachment starts. One that finished growing first gives
    // this hive nothing.
    flowerDetail.availableTime -= attachedAt - flowerDetail.flowerAvailableAt;
    flowerDetail.flowerAvailableAt = attachedAt;
    if (flowerDetail.availableTime <= 0) continue;

    const { rate, boostsUsed: productionBoostsUsed } = getHoneyRateAt(
      stateCopy,
      createdAt,
      attachedAt,
    );
    boostsUsed.push(...productionBoostsUsed);

    // The hive's time left was worked out at its previous rate: convert the
    // honey that time stands for to the rate from here.
    if (rate !== hiveDetail.rate) {
      hiveDetail.availableTime = Math.ceil(
        (hiveDetail.availableTime * hiveDetail.rate) / rate,
      );
      hiveDetail.rate = rate;
    }

    // Stop where the rate changes by itself (e.g. Bee Migration starting);
    // the next round attaches the rest at the new rate.
    const nextChange = getNextHoneyRateChange(stateCopy, attachedAt);
    const uncutUntil =
      attachedAt +
      Math.min(hiveDetail.availableTime, flowerDetail.availableTime);
    const attachedUntil = Math.min(
      uncutUntil,
      nextChange ?? Number.MAX_SAFE_INTEGER,
    );
    carryOn = attachedUntil < uncutUntil ? { flowerId, hiveId } : undefined;

    // Attach to hive
    activeBeehives[hiveId].flowers.push({
      attachedAt,
      attachedUntil,
      id: flowerId,
      rate,
    });

    // Update flowerDetails
    flowerDetails[flowerId].availableTime -= attachedUntil - attachedAt;
    flowerDetails[flowerId].flowerAvailableAt = attachedUntil;
    hiveDetails[hiveId].availableTime -= attachedUntil - attachedAt;
    hiveDetails[hiveId].beehiveAvailableAt = attachedUntil;
  }

  stateCopy.boostsUsedAt = updateBoostUsed({
    game: stateCopy,
    boostNames: boostsUsed,
    createdAt,
  });

  return beehives;
};

export function updateBeehives({ game, createdAt }: UpdateBeehives) {
  let beehivesCopy = updateProducedHoney({ game, createdAt });

  beehivesCopy = removeInactiveFlowers({
    beehives: beehivesCopy,
    createdAt,
    flowers: game.flowers.flowerBeds,
    game,
  });

  beehivesCopy = attachFlowers({
    game: { ...game, beehives: beehivesCopy },
    createdAt,
  });

  return beehivesCopy;
}

/**
 * Honey is banked up to `createdAt` by updateProducedHoney, so every attachment
 * on an active hive is either fully credited or (running/future) holds a stale
 * `rate`. Clearing them lets attachFlowers rebuild the schedule from now with the
 * CURRENT production rate. Remaining flower time and hive capacity are
 * unaffected: with no attachments, flowers are available from now until their
 * ready time and hive capacity is derived from the banked honey.
 */
const clearBankedAttachments = (beehives: Beehives) => {
  const beehivesCopy = cloneDeep(beehives);
  const activeBeehives = getActiveBeehives(beehivesCopy);

  Object.values(activeBeehives).forEach((hive) => {
    hive.flowers = [];
  });

  return beehivesCopy;
};

/**
 * The honey rate from `now` on, as `time:rate` pairs at `now` and at every
 * time it changes by itself. Two states with the same schedule produce the
 * same honey, so placing a Lure before Bee Migration (which changes nothing
 * yet) still counts as a rate change.
 */
export const getHoneyRateSchedule = (game: GameState, now: number): string => {
  const times = [
    now,
    ...getWeatherHoneyBoundaries({
      game,
      events: getWeatherEvents(game),
      from: now,
    }),
  ];

  return times
    .map((at) => `${at}:${getHoneyRateAt(game, now, at).rate}`)
    .join(",");
};

/**
 * Rate boosts (Queen Bee, Beekeeper Hat, Hyper Bees, Flowery Abode, Bear Shrine)
 * change through events that don't touch bees or flowers. When an event changes
 * the honey production rate, bank honey up to `createdAt` at the old rates and
 * rebuild the schedule so the new rate applies from that moment. Other events
 * leave the schedule alone (see updateBeehives).
 */
export function refreshBeehivesOnRateChange({
  gameBefore,
  gameAfter,
  createdAt,
}: {
  gameBefore: GameState;
  gameAfter: GameState;
  createdAt: number;
}): GameState {
  if (
    getHoneyRateSchedule(gameBefore, createdAt) ===
    getHoneyRateSchedule(gameAfter, createdAt)
  ) {
    return gameAfter;
  }

  return {
    ...gameAfter,
    beehives: resettleBeehives({ game: gameAfter, createdAt }),
  };
}

/**
 * Bank honey up to `createdAt` at the rates it was made at, then rebuild every
 * hive's schedule at the rates from now on. For a change the place events
 * don't cover, e.g. a saved layout placing a rate boost.
 */
export function resettleBeehives({
  game,
  createdAt,
}: {
  game: GameState;
  createdAt: number;
}): Beehives {
  let beehives = updateProducedHoney({ game, createdAt });
  beehives = clearBankedAttachments(beehives);

  return attachFlowers({ game: { ...game, beehives }, createdAt });
}
