import { CHICKEN_TIME_TO_EGG } from "features/game/lib/constants";
import { randomInt } from "lib/utils/random";
import {
  assign,
  fromCallback,
  setup,
  type ActorRefFrom,
  type SnapshotFrom,
} from "xstate";

export interface ChickenContext {
  timeElapsed: number;
  timeToEgg: number;
  timeInCurrentState: number;
  fedAt?: number;
}

export type ChickenState = {
  value:
    | "hungry"
    | "eating"
    | "fed"
    | { fed: "sleeping" }
    | { fed: "happy" }
    | "eggReady"
    | "eggLaid";
  context: ChickenContext;
};

type ChickenFeedEvent = {
  type: "FEED";
  fedAt: number;
};

type ChickenEvent =
  | ChickenFeedEvent
  | { type: "COLLECT" }
  | { type: "TICK" }
  | { type: "LAY" };

const assignRandomTimeInState = assign<
  ChickenContext,
  ChickenEvent,
  undefined,
  ChickenEvent,
  never
>({
  timeInCurrentState: ({ context }) => context.timeElapsed + randomInt(7, 22),
});

const reset = assign<
  ChickenContext,
  ChickenEvent,
  undefined,
  ChickenEvent,
  never
>({
  timeElapsed: 0,
  timeInCurrentState: 0,
  fedAt: undefined,
});

const assignFeedDetails = assign<
  ChickenContext,
  ChickenFeedEvent,
  undefined,
  ChickenEvent,
  never
>({
  fedAt: ({ event }) => event.fedAt,
});

const assignTimeElapsed = assign<
  ChickenContext,
  ChickenEvent,
  undefined,
  ChickenEvent,
  never
>({
  timeElapsed: ({ context }) => {
    const now = Date.now();

    return (now - (context.fedAt as number)) / 1000;
  },
});

export const chickenMachine = setup({
  types: {} as {
    context: ChickenContext;
    events: ChickenEvent;
  },
  actors: {
    tick: fromCallback(({ sendBack }) => {
      const interval = setInterval(() => {
        sendBack({ type: "TICK" });
      }, 1000);

      return () => {
        clearInterval(interval);
      };
    }),
  },
  guards: {
    isEggReady: ({ context }) => context.timeElapsed >= context.timeToEgg,
    timeToTransition: ({ context }) =>
      context.timeElapsed > context.timeInCurrentState,
  },
}).createMachine({
  initial: "loading",
  context: {
    timeElapsed: 0,
    timeInCurrentState: 0,
    timeToEgg: CHICKEN_TIME_TO_EGG / 1000, // seconds
  },
  states: {
    loading: {
      always: [
        {
          target: "hungry",
          guard: ({ context }) => isNaN(context.fedAt as number),
        },
        {
          target: "eggReady",
          guard: ({ context }) => context.timeToEgg === 0,
        },
        { target: "fed", actions: assignRandomTimeInState },
      ],
    },
    hungry: {
      on: {
        FEED: {
          target: "eating",
          actions: assignFeedDetails,
        },
      },
    },
    eating: {
      after: {
        5250: {
          target: "fed",
          actions: assignRandomTimeInState,
        },
      },
    },
    fed: {
      initial: "happy",
      invoke: {
        src: "tick",
      },
      states: {
        happy: {
          id: "happy",
          always: [
            {
              target: "#eggReady",
              guard: "isEggReady",
            },
            {
              target: "sleeping",
              guard: "timeToTransition",
              actions: assignRandomTimeInState,
            },
          ],
        },
        sleeping: {
          always: [
            {
              target: "#eggReady",
              guard: "isEggReady",
            },
            {
              target: "happy",
              guard: "timeToTransition",
              actions: assignRandomTimeInState,
            },
          ],
        },
      },
      on: {
        TICK: {
          actions: assignTimeElapsed,
        },
      },
    },
    eggReady: {
      id: "eggReady",
      on: {
        LAY: {
          target: "eggLaid",
        },
      },
    },
    eggLaid: {
      on: {
        COLLECT: {
          target: "hungry",
          actions: reset,
        },
      },
    },
  },
});

export type MachineState = SnapshotFrom<typeof chickenMachine>;

export type MachineInterpreter = ActorRefFrom<typeof chickenMachine>;
