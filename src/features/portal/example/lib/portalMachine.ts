import { OFFLINE_FARM } from "features/game/lib/landData";
import type { GameState } from "features/game/types/game";
import {
  type ActorRefFrom,
  type SnapshotFrom,
  assign,
  fromPromise,
  setup,
} from "xstate";
import { getJwt, getUrl, loadPortal } from "../../actions/loadPortal";
import { CONFIG } from "lib/config";
import { decodeToken } from "features/auth/actions/login";

export interface Context {
  id: number;
  jwt: string;
  state: GameState;
}

export type PortalEvent = { type: "PURCHASED" } | { type: "RETRY" };

export type PortalState = {
  value: "initialising" | "error" | "unauthorised" | "loading" | "playing";
  context: Context;
};

export const portalMachine = setup({
  types: {} as {
    context: Context;
    events: PortalEvent;
  },
  actors: {
    loadPortalGame: fromPromise(
      async ({ input }: { input: { context: Context } }) => {
        const { context } = input;

        if (!getUrl()) {
          return {
            game: OFFLINE_FARM,
          };
        }

        const { farmId } = decodeToken(context.jwt as string);

        // Load the game data
        const { game } = await loadPortal({
          portalId: CONFIG.PORTAL_APP,
          token: context.jwt as string,
        });

        return { game, farmId };
      },
    ),
  },
}).createMachine({
  id: "festivalOfColorsMachine",
  initial: "initialising",
  context: {
    id: 0,
    jwt: getJwt(),
    state: (CONFIG.API_URL ? undefined : OFFLINE_FARM) as GameState,
  },
  states: {
    initialising: {
      always: [
        {
          target: "unauthorised",
          // TODO: Also validate token
          guard: ({ context }) => !!CONFIG.API_URL && !context.jwt,
        },
        {
          target: "loading",
        },
      ],
    },

    loading: {
      id: "loading",
      invoke: {
        src: "loadPortalGame",
        input: ({ context, event }) => ({ context, event }),
        onDone: [
          {
            target: "playing",
            actions: assign({
              state: ({ event }) => event.output.game,
              id: ({ event }) => event.output.farmId as number,
            }),
          },
        ],
        onError: {
          target: "error",
        },
      },
    },

    playing: {
      on: {
        PURCHASED: {
          actions: [
            () => {
              // Put your logic once purchase is complete
              alert("Thank you for purchasing!");
            },
          ],
        },
      },
    },

    error: {
      on: {
        RETRY: {
          target: "initialising",
        },
      },
    },
    unauthorised: {},
  },
});

export type MachineInterpreter = ActorRefFrom<typeof portalMachine>;

export type PortalMachineState = SnapshotFrom<typeof portalMachine>;
