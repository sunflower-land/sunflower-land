import {
  setup,
  assign,
  fromPromise,
  type ActorRefFrom,
  type SnapshotFrom,
} from "xstate";
import { randomID } from "lib/utils/random";
import { bid } from "features/game/actions/bid";
import { cancelBid as cancelBidAction } from "features/game/actions/cancelBid";
import type {
  GameState,
  InventoryItemName,
  AuctionNFT,
} from "features/game/types/game";
import { getAuctionResults } from "features/game/actions/getAuctionResults";
import type { BumpkinItem } from "../types/bumpkin";
import { CONFIG } from "lib/config";
import { loadAuctions } from "features/retreat/components/auctioneer/actions/loadAuctions";
import { mfTrack } from "lib/moonforgeAnalytics";

export type AuctionBase = {
  auctionId: string;
  startAt: number;
  endAt: number;
  supply: number;
  sfl: number;
  ingredients: Partial<Record<InventoryItemName, number>>;
  chapterLimit: number;
};

export type CollectibleAuction = AuctionBase & {
  type: "collectible";
  collectible: InventoryItemName;
};

export type WearableAuction = AuctionBase & {
  type: "wearable";
  wearable: BumpkinItem;
};

export type NFTAuction = AuctionBase & {
  type: "nft";
  nft: AuctionNFT;
  startId: number;
  chapterLimit: number;
};

export type Auction = CollectibleAuction | WearableAuction | NFTAuction;

export type LeaderboardBid = {
  rank: number;
  tickets: number;
  experience: number;
  /** Ascension snapshotted on the bid — read with `experience` to derive the level. */
  ascensionLevel?: number;
  sfl: number;
  items: Partial<Record<InventoryItemName, number>>;
  farmId: number;
  username?: string;
};

export type AuctionResults = {
  status: "loser" | "winner" | "pending" | "tiebreaker";
  leaderboard: LeaderboardBid[];
  participantCount: number;
  rank: number;
  supply: number;
  endAt: number;
};
export interface Context {
  farmId: number;
  token: string;
  deviceTrackerId: string;
  username?: string;
  bid?: GameState["auctioneer"]["bid"];
  auctions: Auction[];
  totalSupply: Record<string, number>;
  auctionId: string;
  transactionId: string;
  results?: AuctionResults;
  canAccess: boolean;
  linkedAddress?: string;
}

type BidEvent = {
  type: "BID";
  tickets: number;
  auctionId: string;
};

export type MintedEvent = {
  item: InventoryItemName | BumpkinItem | AuctionNFT;
  sessionId: string;
};

type RefreshEvent = {
  type: "REFRESH";
  linkedAddress?: string;
};

type OpenEvent = {
  type: "OPEN";
  gameState: GameState;
};

export type BlockchainEvent =
  | BidEvent
  | RefreshEvent
  | OpenEvent
  | { type: "DRAFT_BID" }
  | { type: "CANCEL" }
  | { type: "CHECK_RESULTS" }
  | { type: "REFUND" }
  | { type: "CONTINUE" };

type InvokeInput = {
  context: Context;
  event: BlockchainEvent;
};

const createBidActor = (onUpdate: (game: GameState) => void) =>
  fromPromise(async ({ input }: { input: InvokeInput }) => {
    const { context, event } = input;
    const { tickets, auctionId } = event as BidEvent;

    const { game } = await bid({
      farmId: Number(context.farmId),
      token: context.token as string,
      auctionId,
      transactionId: context.transactionId as string,
      tickets,
    });

    onUpdate(game);

    mfTrack("auction_bid", {
      item_id: auctionId,
      bid_amount: tickets,
    });

    return {
      bid: game.auctioneer.bid,
    };
  });

const createCancelBidActor = (onUpdate: (game: GameState) => void) =>
  fromPromise(async ({ input }: { input: InvokeInput }) => {
    const { context } = input;
    if (!context.bid) {
      throw new Error("No bid to cancel");
    }

    const { game } = await cancelBidAction({
      farmId: Number(context.farmId),
      auctionId: context.bid.auctionId,
      token: context.token as string,
      transactionId: context.transactionId as string,
    });

    onUpdate(game);

    return {
      bid: game.auctioneer.bid,
    };
  });

const auctioneerMachine = setup({
  types: {} as {
    context: Context;
    events: BlockchainEvent;
    input: Partial<Context>;
  },
  actors: {
    loadAuctions: fromPromise(async ({ input }: { input: InvokeInput }) => {
      const { context } = input;
      const { auctions, totalSupply } = await loadAuctions({
        token: context.token,
        transactionId: context.transactionId as string,
      });

      return {
        auctions,
        totalSupply,
        auctionId: auctions.length > 0 ? auctions[0].auctionId : undefined,
      };
    }),
    bid: createBidActor(() => undefined),
    cancelBid: createCancelBidActor(() => undefined),
    checkResults: fromPromise(async ({ input }: { input: InvokeInput }) => {
      const { context } = input;
      const auctionResult = await getAuctionResults({
        farmId: Number(context.farmId),
        token: context.token as string,
        auctionId: context.bid?.auctionId as string,
        transactionId: context.transactionId as string,
      });

      return { auctionResult: auctionResult as AuctionResults };
    }),
  },
  actions: {
    setTransactionId: assign({
      transactionId: () => randomID(),
    }),
    clearTransactionId: assign({
      transactionId: () => randomID(),
    }),
  },
}).createMachine({
  id: "auctioneerMachine",
  initial: "initialising",
  context: ({ input }) => ({
    farmId: 0,
    transactionId: "?",
    auctionId: "test-auction-1",
    token: "",
    deviceTrackerId: "",
    canAccess: false,
    linkedAddress: "",
    totalSupply: {},

    // Offline testing
    results: {
      endAt: Date.now() + 100000,
      leaderboard: [
        {
          farmId: 44,
          experience: 10,
          items: { Gold: 50, Gem: 30, Radish: 50 },
          username: "Big Farmer",
          sfl: 1000,
          tickets: 5,
          rank: 1,
        },
        {
          farmId: 1,
          experience: 10,
          items: { Gold: 5, Gem: 3, Radish: 5 },
          sfl: 100,
          tickets: 5,
          username: "Top Dog",
          rank: 2,
        },
        {
          farmId: 122078,
          experience: 10,
          items: { Gold: 5, Gem: 3, Radish: 5 },
          sfl: 100,
          tickets: 5,
          rank: 3,
        },
        {
          farmId: 156788,
          experience: 10,
          items: { Gold: 5, Gem: 3, Radish: 5 },
          sfl: 100,
          tickets: 5,
          rank: 50,
        },
        // {
        //   farmId: 1,
        //   experience: 10,
        //   items: { Gold: 5, "Gem": 3, Radish: 5 },
        //   sfl: 100,
        //   tickets: 5,
        //   rank: 53,
        // },
      ],
      participantCount: 53,
      rank: 56,
      status: "winner",
      supply: 50,
    },

    auctions: [
      {
        auctionId: "test-auction-1",
        type: "collectible",
        collectible: "Sir Goldensnout",
        endAt: Date.now() + 70000,
        startAt: Date.now() - 1000,
        ingredients: {
          Wood: 1,
          Gold: 10,
        },
        sfl: 5,
        supply: 100,
        chapterLimit: 1,
      },
      {
        auctionId: "test-auction-2",
        type: "wearable",
        wearable: "Acorn Hat",
        startAt: Date.now() + 1000000,
        endAt: Date.now() + 1200000,
        ingredients: {
          Wood: 1,
          Gold: 10,
        },
        sfl: 5,
        supply: 5000,
        chapterLimit: 1,
      },
    ],
    ...input,
  }),
  states: {
    idle: {},
    loading: {
      entry: "setTransactionId",
      invoke: {
        src: "loadAuctions",
        input: ({ context, event }) => ({ context, event }),
        onDone: {
          target: "initialising",
          actions: [
            assign({
              totalSupply: ({ event }) => event.output.totalSupply,
              auctions: ({ event }) => event.output.auctions,
              auctionId: ({ event }) => event.output.auctionId as string,
            }),
          ],
        },
        onError: {
          target: "error",
        },
      },
    },
    initialising: {
      always: [
        {
          target: "noAccess",
          guard: ({ context }) => {
            return !context.canAccess;
          },
        },
        {
          target: "noWallet",
          guard: ({ context }) => {
            return !context.linkedAddress;
          },
        },
        {
          target: "missingAuction",
          guard: ({ context }) =>
            !!context.bid &&
            !context.auctions.find(
              (auction) => auction.auctionId === context.bid?.auctionId,
            ),
        },
        {
          target: "bidded",
          guard: ({ context }) => !!context.bid,
        },
        {
          target: "introduction",
          guard: () => !localStorage.getItem("auctioneer_tutorial"),
        },
        {
          target: "playing",
        },
      ],
    },
    introduction: {
      on: {
        CONTINUE: {
          target: "playing",
          actions: () =>
            localStorage.setItem("auctioneer_tutorial", Date.now().toString()),
        },
      },
    },

    playing: {
      entry: "clearTransactionId",
      on: {
        DRAFT_BID: {
          target: "draftingBid",
        },
      },
    },
    draftingBid: {
      on: {
        BID: {
          target: "bidding",
        },
        CANCEL: {
          target: "playing",
        },
      },
    },
    bidding: {
      entry: "setTransactionId",
      invoke: {
        src: "bid",
        input: ({ context, event }) => ({ context, event }),
        onDone: {
          target: "bidded",
          actions: [
            assign({
              bid: ({ event }) => event.output.bid,
            }),
          ],
        },
        onError: {
          target: "error",
        },
      },
    },
    cancelling: {
      entry: "setTransactionId",
      invoke: {
        src: "cancelBid",
        input: ({ context, event }) => ({ context, event }),
        onDone: {
          target: "playing",
          actions: [
            assign({
              bid: ({ event }) => event.output.bid,
            }),
          ],
        },
        onError: {
          target: "error",
        },
      },
    },
    bidded: {
      on: {
        CANCEL: "cancelling",
        CHECK_RESULTS: "checkingResults",
      },
    },
    checkingResults: {
      entry: "setTransactionId",
      invoke: {
        src: "checkResults",
        input: ({ context, event }) => ({ context, event }),
        onDone: [
          {
            guard: ({ event }) =>
              event.output.auctionResult.status === "winner",
            target: "winner",
            actions: assign({
              results: ({ event }) => event.output.auctionResult,
            }),
          },
          {
            guard: ({ event }) =>
              event.output.auctionResult.status === "tiebreaker",
            target: "tiebreaker",
            actions: assign({
              results: ({ event }) => event.output.auctionResult,
            }),
          },
          {
            guard: ({ event }) => event.output.auctionResult.status === "loser",
            target: "loser",
            actions: assign({
              results: ({ event }) => event.output.auctionResult,
            }),
          },
          {
            target: "pending",
          },
        ],
        onError: {
          target: "error",
        },
      },
    },

    winner: {},
    noAccess: {},
    noWallet: {
      on: {
        REFRESH: {
          // The auctions are already loaded
          target: "initialising",
          actions: assign({
            linkedAddress: ({ context, event }) =>
              (event as RefreshEvent).linkedAddress ?? context.linkedAddress,
          }),
        },
      },
    },

    missingAuction: {
      on: {
        REFUND: "refunded",
      },
    },

    loser: {
      on: {
        REFUND: "refunded",
      },
    },

    tiebreaker: {
      on: {
        REFUND: "refunded",
      },
    },

    pending: {},
    refunded: {},

    error: {
      on: {
        REFRESH: "loading",
      },
    },
  },
  on: {
    OPEN: {
      target: CONFIG.API_URL ? ".loading" : ".initialising",
      actions: assign({
        bid: ({ event }) => event.gameState.auctioneer.bid,
      }),
    },
  },
});

export const createAuctioneerMachine = ({
  onUpdate,
}: {
  onUpdate: (game: GameState) => void;
}) =>
  auctioneerMachine.provide({
    actors: {
      bid: createBidActor(onUpdate),
      cancelBid: createCancelBidActor(onUpdate),
    },
  });

export type AuctioneerMachineState = SnapshotFrom<
  ReturnType<typeof createAuctioneerMachine>
>;

export type MachineInterpreter = ActorRefFrom<
  ReturnType<typeof createAuctioneerMachine>
>;
