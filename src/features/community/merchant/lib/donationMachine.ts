import { type ActorRefFrom, assign, fromPromise, setup } from "xstate";

import type Decimal from "decimal.js-light";
import type { ErrorCode } from "lib/errors";
import { CONFIG } from "lib/config";
import { wallet } from "lib/blockchain/wallet";

const frogDonationAddress = CONFIG.FROG_DONATION;

export interface Context {
  hasDonated: boolean;
  errorCode?: ErrorCode;
}

type DonateEvent = {
  type: "DONATE";
  donation: number | Decimal;
  to?: string;
};

type Event = DonateEvent | { type: "BOTTLE_CLICK" } | { type: "CLOSE" };

export type DonationState = {
  value: "idle" | "floating" | "donating" | "donated" | "error" | "confirming";
  context: Context;
};

export const donationMachine = setup({
  types: {} as {
    context: Context;
    events: Event;
  },
  actors: {
    donate: fromPromise(
      async ({
        input,
      }: {
        input: { context: Context; event: Event };
      }): Promise<void> => {
        const { event } = input;
        const { donation, to } = event as DonateEvent;

        await wallet.donate(
          donation as number,
          (to || frogDonationAddress) as `0x${string}`,
        );
      },
    ),
  },
  actions: {
    assignErrorMessage: assign({
      errorCode: ({ event }) => (event as any).error.message,
    }),
  },
}).createMachine({
  id: "donation",
  initial: "idle",
  context: {
    hasDonated: false,
  },
  states: {
    idle: {
      on: {
        BOTTLE_CLICK: {
          target: "floating",
        },
        DONATE: {
          target: "confirming",
        },
      },
    },
    floating: {
      on: {
        DONATE: {
          target: "confirming",
        },
        CLOSE: {
          target: "idle",
        },
      },
    },
    confirming: {
      on: {
        DONATE: {
          target: "donating",
        },
      },
    },
    donating: {
      invoke: {
        src: "donate",
        input: ({ context, event }) => ({ context, event }),
        onDone: {
          target: "donated",
          actions: assign({ hasDonated: () => true }),
        },
        onError: {
          target: "error",
          actions: "assignErrorMessage",
        },
      },
    },
    donated: {},
    error: {},
  },
});

export type MachineInterpreter = ActorRefFrom<typeof donationMachine>;
