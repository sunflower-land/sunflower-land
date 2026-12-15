import {
  assign,
  fromCallback,
  setup,
  type ActorRefFrom,
  type SnapshotFrom,
} from "xstate";
import type { Animal } from "../types/game";
import { getNextLoveAvailableAt } from "../events/landExpansion/loveAnimal";

interface TContext {
  animal?: Animal;
}

type AnimalFeedEvent = { type: "FEED"; animal: Animal };
type AnimalLoveEvent = { type: "LOVE"; animal: Animal };
type AnimalCureEvent = { type: "CURE"; animal: Animal };
type AnimalSickEvent = { type: "SICK"; animal: Animal };
type AnimalClaimProduceEvent = { type: "CLAIM_PRODUCE"; animal: Animal };
type AnimalInstantWakeUpEvent = { type: "INSTANT_WAKE_UP"; animal: Animal };
type TEvent =
  | AnimalFeedEvent
  | AnimalLoveEvent
  | AnimalClaimProduceEvent
  | AnimalSickEvent
  | AnimalCureEvent
  | { type: "TICK" }
  | AnimalInstantWakeUpEvent;

/**
 * The machine has no access to game state, so it cannot derive a windowed wake
 * time itself. Components hand it an animal resolved through `resolveAnimal`,
 * whose `awakeAt` is already the live value — see that helper.
 */
const isAnimalSleeping = (context: TContext) => {
  if (!context.animal) return false;

  return context.animal.awakeAt > Date.now();
};

const isAnimalNeedsLove = (context: TContext) => {
  if (!context.animal) return false;

  return (
    getNextLoveAvailableAt(context.animal, context.animal.awakeAt) < Date.now()
  );
};

export const animalMachine = setup({
  types: {} as {
    context: TContext;
    events: TEvent;
    input: TContext;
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
}).createMachine({
  // Machine identifier
  id: "animalMachine",

  // Initial state
  initial: "initial",

  // Animal will be passed in on initialization of the machine
  context: ({ input }) => ({
    animal: input.animal,
  }),
  on: {
    // If the animal is instant wake up it will be moved to the initial state.
    INSTANT_WAKE_UP: {
      target: ".initial",
      actions: assign({
        animal: ({ event }) => (event as AnimalInstantWakeUpEvent).animal,
      }),
    },

    // Sickness can happen at any time so it will be handled here.
    // If the animal is sleeping or needs love, it will not be moved into the sick state.
    SICK: [
      {
        target: ".sick",
        guard: ({ context }) => {
          return !isAnimalSleeping(context) && !isAnimalNeedsLove(context);
        },
        actions: assign({
          animal: ({ event }) => (event as AnimalSickEvent).animal,
        }),
      },
      {
        actions: assign({
          animal: ({ event }) => {
            return (event as AnimalSickEvent).animal;
          },
        }),
      },
    ],
  },
  // State definitions
  states: {
    initial: {
      always: [
        // Animal has levelled up due to affection. It should remain asleep and then can claim produce once it wakes.
        {
          target: "sleeping",
          guard: ({ context }) =>
            context.animal?.state === "ready" && isAnimalSleeping(context),
        },
        // Even if the animal is sick, it can still be ready to claim produce
        {
          target: "ready",
          guard: ({ context }) => context.animal?.state === "ready",
        },
        {
          target: "needsLove",
          guard: ({ context }) =>
            isAnimalSleeping(context) && isAnimalNeedsLove(context),
        },
        // Even if the animal is sick, it can still be sleeping
        {
          target: "sleeping",
          guard: ({ context }) => isAnimalSleeping(context),
        },
        {
          target: "sick",
          guard: ({ context }) => {
            return (
              !isAnimalSleeping(context) && context.animal?.state === "sick"
            );
          },
        },
        {
          target: "idle",
        },
      ],
    },
    sick: {
      id: "sick",
      on: {
        // An animal with banked claims is cured back to ready.
        CURE: [
          {
            target: "ready",
            guard: ({ event }) => event.animal.state === "ready",
            actions: assign({
              animal: ({ event }) => (event as AnimalCureEvent).animal,
            }),
          },
          {
            target: "idle",
            actions: assign({
              animal: ({ event }) => (event as AnimalCureEvent).animal,
            }),
          },
        ],
      },
    },
    ready: {
      on: {
        CLAIM_PRODUCE: {
          target: "sleeping",
          actions: assign({
            animal: ({ event }) => (event as AnimalClaimProduceEvent).animal,
          }),
        },
      },
    },
    happy: {
      on: {
        FEED: [
          {
            target: "happy",
            reenter: true,
            guard: ({ event }) => event.animal.state === "happy",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
          {
            target: "sad",
            guard: ({ event }) => event.animal.state === "sad",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
          {
            target: "ready",
            guard: ({ event }) => event.animal.state === "ready",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
          {
            target: "idle",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
        ],
      },
      after: {
        2000: [
          {
            target: "sleeping",
            guard: ({ context }) => isAnimalSleeping(context),
          },
          { target: "idle" },
        ],
      },
    },
    sad: {
      on: {
        FEED: [
          {
            target: "happy",
            guard: ({ event }) => event.animal.state === "happy",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
          {
            target: "sad",
            reenter: true,
            guard: ({ event }) => event.animal.state === "sad",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
          {
            target: "ready",
            guard: ({ event }) => event.animal.state === "ready",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
          {
            target: "idle",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
        ],
      },
      after: {
        2000: [
          {
            target: "sleeping",
            guard: ({ context }) => isAnimalSleeping(context),
          },
          { target: "idle" },
        ],
      },
    },
    idle: {
      on: {
        FEED: [
          {
            target: "happy",
            guard: ({ event }) => event.animal.state === "happy",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
          {
            target: "sad",
            guard: ({ event }) => event.animal.state === "sad",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
          {
            target: "ready",
            guard: ({ event }) => event.animal.state === "ready",
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
          {
            target: "idle",
            reenter: true,
            actions: assign({
              animal: ({ event }) => (event as AnimalFeedEvent).animal,
            }),
          },
        ],
      },
    },
    sleeping: {
      invoke: {
        src: "tick",
      },
      on: {
        CURE: {
          actions: assign({
            animal: ({ event }) => (event as AnimalCureEvent).animal,
          }),
        },
        TICK: [
          {
            target: "sick",
            guard: ({ context }) =>
              !isAnimalSleeping(context) && context.animal?.state === "sick",
          },
          {
            target: "ready",
            guard: ({ context }) =>
              !isAnimalSleeping(context) && context.animal?.state === "ready",
          },
          {
            target: "idle",
            guard: ({ context }) => !isAnimalSleeping(context),
          },
          {
            target: "needsLove",
            guard: ({ context }) => isAnimalNeedsLove(context),
          },
        ],
      },
    },
    needsLove: {
      invoke: {
        src: "tick",
      },
      on: {
        // A cure while asleep and unloved keeps the cured animal, so a banked
        // animal still wakes as ready.
        CURE: {
          actions: assign({
            animal: ({ event }) => (event as AnimalCureEvent).animal,
          }),
        },
        TICK: [
          // A banked animal is still ready when it wakes unloved.
          {
            target: "ready",
            guard: ({ context }) =>
              !isAnimalSleeping(context) && context.animal?.state === "ready",
          },
          {
            target: "idle",
            guard: ({ context }) => !isAnimalSleeping(context),
          },
          {
            target: "sick",
            guard: ({ context }) =>
              !isAnimalSleeping(context) && context.animal?.state === "sick",
          },
        ],
        LOVE: {
          target: "sleeping",
          actions: assign({
            animal: ({ event }) => (event as AnimalLoveEvent).animal,
          }),
        },
      },
    },
  },
});

export type TState = SnapshotFrom<typeof animalMachine>;

export type AnimalMachineInterpreter = ActorRefFrom<typeof animalMachine>;
