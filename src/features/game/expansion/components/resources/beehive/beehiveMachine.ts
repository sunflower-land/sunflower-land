import { DEFAULT_HONEY_PRODUCTION_TIME } from "features/game/lib/updateBeehives";
import {
  getActiveFlower,
  getCurrentHoneyProduced,
  getCurrentSpeed,
} from "features/game/lib/beehiveProduction";
import type { Beehive, GameState } from "features/game/types/game";
import {
  type ActorRefFrom,
  type SnapshotFrom,
  assign,
  fromCallback,
  setup,
} from "xstate";

export type AttachedFlower = {
  id: string;
  attachedAt: number;
  attachedUntil: number;
};

export interface BeehiveContext {
  honeyProduced: number;
  currentSpeed: number;
  hive: Beehive;
  isProducing?: boolean;
  attachedFlower?: AttachedFlower;
  gameState: GameState;
}

type UpdateHoneyProduced = { type: "UPDATE_HONEY_PRODUCED" };
type HiveBuzz = { type: "BUZZ" };
type UpdateHive = {
  type: "UPDATE_HIVE";
  updatedHive: Beehive;
};
type NewActiveFlower = { type: "NEW_ACTIVE_FLOWER" };
type BeeAnimationDone = { type: "BEE_ANIMATION_DONE" };
type HarvestHoney = {
  type: "HARVEST_HONEY";
  updatedHive: Beehive;
};

type BeehiveEvent =
  | UpdateHoneyProduced
  | HiveBuzz
  | UpdateHive
  | NewActiveFlower
  | HarvestHoney
  | BeeAnimationDone;

const isFlowerProducing = (attachedFlower?: AttachedFlower) => {
  if (!attachedFlower) return false;
  if (attachedFlower.attachedAt > Date.now()) return false;
  if (attachedFlower.attachedUntil < Date.now()) return false;

  return true;
};

const getSyncedHiveContext = (hive: Beehive) => {
  const attachedFlower = getActiveFlower(hive);

  return {
    hive,
    honeyProduced: getCurrentHoneyProduced(hive),
    currentSpeed: getCurrentSpeed(hive),
    attachedFlower,
    isProducing: isFlowerProducing(attachedFlower),
  };
};

export const beehiveMachine = setup({
  types: {} as {
    context: BeehiveContext;
    events: BeehiveEvent;
    input: BeehiveContext;
  },
  actors: {
    startHive: fromCallback(({ sendBack }) => {
      sendBack({ type: "BUZZ" });
      const interval = setInterval(() => {
        sendBack({ type: "BUZZ" });
      }, 1000);

      return () => {
        clearInterval(interval);
      };
    }),
  },
  actions: {
    checkAndUpdateHoney: assign({
      honeyProduced: ({ context: { hive } }) => getCurrentHoneyProduced(hive),
      currentSpeed: ({ context: { hive } }) => getCurrentSpeed(hive),
      isProducing: ({ context: { attachedFlower } }) =>
        isFlowerProducing(attachedFlower),
    }),
    updateActiveFlower: assign({
      attachedFlower: ({ context: { hive } }) => getActiveFlower(hive),
    }),
    updateHive: assign(({ event }) =>
      getSyncedHiveContext((event as UpdateHive).updatedHive),
    ),
    harvestHoney: assign(({ event }) =>
      getSyncedHiveContext((event as HarvestHoney).updatedHive),
    ),
    removeActiveFlower: assign(() => ({
      attachedFlower: undefined,
    })),
  },
  guards: {
    hasNewActiveFlower: ({ context: { attachedFlower, hive } }) => {
      if (attachedFlower) return false;
      const activeFlower = getActiveFlower(hive);

      return !!activeFlower;
    },
    isFull: ({ context }) => {
      return context.honeyProduced >= DEFAULT_HONEY_PRODUCTION_TIME;
    },
    isFlowerReady: ({ context: { attachedFlower } }) => {
      if (!attachedFlower) return false;

      return attachedFlower.attachedUntil < Date.now();
    },
  },
}).createMachine({
  id: "beehive",
  context: ({ input }) => input,
  initial: "prepareHive",
  states: {
    prepareHive: {
      id: "prepareHive",
      always: [
        { target: "honeyReady", guard: "isFull" },
        {
          target: "showBeeAnimation",
          guard: "hasNewActiveFlower",
          actions: "updateActiveFlower",
        },
        {
          target: "hiveBuzzing",
        },
      ],
    },
    hiveBuzzing: {
      id: "hiveBuzzing",
      invoke: {
        src: "startHive",
      },
      on: {
        BUZZ: [
          {
            target: "honeyReady",
            guard: "isFull",
            actions: "checkAndUpdateHoney",
          },
          {
            guard: "isFlowerReady",
            actions: ["checkAndUpdateHoney", "removeActiveFlower"],
          },
          {
            target: "showBeeAnimation",
            guard: "hasNewActiveFlower",
            actions: "updateActiveFlower",
          },
          {
            actions: "checkAndUpdateHoney",
          },
        ],
        UPDATE_HIVE: {
          actions: "updateHive",
        },
      },
    },
    showBeeAnimation: {
      invoke: {
        src: "startHive",
      },
      on: {
        BUZZ: [
          {
            target: "honeyReady",
            guard: "isFull",
            actions: "checkAndUpdateHoney",
          },
          {
            guard: "isFlowerReady",
            actions: ["checkAndUpdateHoney", "removeActiveFlower"],
          },
          {
            target: "showBeeAnimation",
            guard: "hasNewActiveFlower",
            actions: "updateActiveFlower",
            reenter: true,
          },
          {
            actions: "checkAndUpdateHoney",
          },
        ],
        BEE_ANIMATION_DONE: {
          target: "hiveBuzzing",
        },
        UPDATE_HIVE: {
          actions: "updateHive",
        },
      },
    },
    honeyReady: {
      on: {
        UPDATE_HIVE: {
          target: "prepareHive",
          actions: "updateHive",
        },
        HARVEST_HONEY: {
          target: "prepareHive",
          actions: "harvestHoney",
        },
      },
    },
  },
});

export type BeehiveMachineState = SnapshotFrom<typeof beehiveMachine>;

export type MachineInterpreter = ActorRefFrom<typeof beehiveMachine>;
