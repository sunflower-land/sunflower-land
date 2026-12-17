import {
  createMachine,
  assign,
  and,
  enqueueActions,
  fromPromise,
  not,
  sendTo,
  stateIn,
  type ActorRef,
  type AnyActorRef,
  type DoneActorEvent,
  type InputFrom,
  type ParameterizedObject,
  type ProvidedActor,
  type SnapshotFrom,
  type TransitionsConfig as XStateTransitionsConfig,
} from "xstate";
import {
  PLAYING_EVENTS,
  type PlacementEvent,
  PLACEMENT_EVENTS,
  type GameEvent,
  type PlayingEvent,
  type GameEventName,
  VISITING_EVENTS,
  type VisitingEvent,
  LOCAL_VISITING_EVENTS,
} from "../events";

import {
  ART_MODE,
  type Context as AuthContext,
} from "features/auth/lib/authMachine";
import { wallet } from "../../../lib/blockchain/wallet";

import type {
  GameState,
  Inventory,
  InventoryItemName,
  PlacedLamp,
  Purchase,
} from "../types/game";
import { loadSession, type SocialDetails } from "../actions/loadSession";
import { expectRequestTokens } from "lib/requestToken";
import { resolveSocialDetails } from "./socialDetails";
import { EMPTY } from "./constants";
import { autosave } from "../actions/autosave";
import { type ErrorCode, ERRORS } from "lib/errors";
import { makeGame } from "./transforms";
import { reset } from "features/farming/hud/actions/reset";
import { processEvent } from "./processEvent";
import {
  applyDraftEvent,
  applyLiveEvent,
  beginDraft,
  commitDraft,
  discardDraft,
  isDraftEvent,
  PERSON_PLACEMENT_EVENT_NAMES,
  rekeyDraft,
  settleLandscapingSave,
} from "./landscapingDraft";
import { replayActions } from "./replayActions";
import type { ArrangementConflict } from "features/game/events/landExpansion/applyArrangement";
import {
  landscapingMachine,
  type LandscapingPlaceableType,
  type SaveEvent,
} from "../expansion/placeable/landscapingMachine";
import { isSwarming } from "../events/detectBot";
import { generateTestLand } from "../expansion/actions/generateLand";

import { loadGameStateForVisit } from "../actions/loadGameStateForVisit";
import { randomID } from "lib/utils/random";

import { buySFL } from "../actions/buySFL";
import type { PlaceableLocation } from "../types/collectibles";
import {
  getIntroductionRead,
  getReferralsAnnouncementLastRead,
  getVipRead,
} from "features/announcements/announcementsStorage";
import { getStarterOfferShown } from "./starterOfferStorage";
import { depositToFarm } from "lib/blockchain/Deposit";
import Decimal from "decimal.js-light";
import { setOnboardingComplete } from "features/auth/actions/onboardingComplete";
import type { Announcements } from "../types/announcements";
import {
  type Currency,
  buyBlockBucks,
  buyBlockBucksMATIC,
} from "../actions/buyGems";
import type { BumpkinItem } from "../types/bumpkin";
import { getAuctionResults } from "../actions/getAuctionResults";
import type { AuctionResults } from "./auctionMachine";
import type { RaffleSnapshotWinner } from "features/world/ui/chapterRaffles/actions/loadRaffleResults";
import { onboardingAnalytics } from "lib/onboardingAnalytics";
import { gameAnalytics } from "lib/gameAnalytics";
import { mfIdentify, mfSetUser, mfTrack } from "lib/moonforgeAnalytics";
import {
  hasCompletedLoginStep,
  markLoginStepCompleted,
  trackTutorialStep,
} from "lib/moonforgeTutorial";
import { portal } from "features/world/ui/community/actions/portal";

import { CONFIG } from "lib/config";
import {
  type TradeableName,
  sellMarketResourceRequest,
} from "../actions/sellMarketResource";
import { setCachedMarketPrices } from "features/world/ui/market/lib/marketCache";
import {
  applyPreviewLocalStorage,
  getPreviewFarm,
} from "./preview/previewState";
import { mergeLocalVisitProgress } from "./mergeLocalVisitProgress";
import { isValidRedirect } from "features/portal/lib/portalUtil";
import {
  type Effect,
  STATE_MACHINE_EFFECTS,
  postEffect,
  type StateMachineStateName,
  type StateNameWithStatus,
  STATE_MACHINE_VISIT_EFFECTS,
  type StateMachineVisitStateName,
  type StateMachineVisitEffectName,
  sanitizeEffectForBackend,
} from "../actions/effect";
import {
  TRANSACTION_SIGNATURES,
  type TransactionName,
} from "../types/transactions";
import { getKeys } from "lib/object";
import { getLastTemperateSeasonStartedAt } from "./temperateSeason";
import { hasLifetimeFarmerBanner, hasVipAccess } from "./vipAccess";
import {
  getWithdrawCooldownItems,
  type WithdrawCooldowns,
} from "./withdrawCooldown";
import {
  getActiveCalendarEvent,
  type SeasonalEventName,
} from "../types/calendar";
import { getUnacknowledgedWeather } from "./weatherEventPopup";
import { hasAcknowledgedTcs } from "../events/landExpansion/acknowledgeTcs";
import { getConnection, getChainId } from "@wagmi/core";
import { config } from "features/wallet/WalletProvider";
import { depositFlower } from "lib/blockchain/DepositFlower";
import type { NetworkOption } from "features/island/hud/components/deposit/DepositFlower";
import { depositSFL } from "lib/blockchain/DepositSFL";
import { isWaypointWalletDisabled } from "lib/flags";
import {
  isRoninWallet,
  getRoninWaypointPopupShown,
} from "features/roninMigration/roninWaypointPopup";
import { isDailyRewardReady } from "../events/landExpansion/claimDailyReward";
import { getDailyRewardLastAcknowledged } from "../components/DailyReward";
import type { LanguageCode } from "lib/i18n/dictionaries/language";
import { getAscensionLevel, meetsLevelRequirement } from "./level";

// Run at startup in case removed from query params
const portalName = new URLSearchParams(window.location.search).get("portal");

const getRedirect = () => {
  const code = new URLSearchParams(window.location.search).get("redirect");

  return code;
};

const getError = () => {
  const error = new URLSearchParams(window.location.search).get("error");

  return error;
};

export type PastAction = GameEvent & {
  createdAt: Date;
};

export interface Context {
  farmId: number;
  state: GameState;
  farmAddress?: string;
  actions: PastAction[];
  /** Saved plantings whose server state has not been applied locally. */
  unconfirmedFlowerBeds?: ReadonlySet<string>;
  /**
   * Landscaping sandbox (farm only). While landscaping, `state` is the draft:
   * placement edits are applied locally and logged in `draftActions`, never
   * autosaved; `baseState` is the farm without them (what Cancel restores).
   * Save posts one `arrangement.saved` effect - see lib/landscapingDraft.ts.
   */
  baseState?: GameState;
  draftActions: PastAction[];
  landscapingLocation?: PlaceableLocation;
  /** Conflicts the server reported for the last rejected commit. */
  arrangementConflicts?: ArrangementConflict[];
  sessionId?: string;
  errorCode?: ErrorCode;
  // Detail the API attached to the last error, e.g. `availableAt` on a
  // social account cooldown. Set alongside `errorCode`, cleared with it.
  errorDetails?: Record<string, unknown>;
  transactionId?: string;
  fingerprint?: string;
  goblinSwarm?: Date;
  deviceTrackerId?: string;
  revealed?: {
    coins: number;
    balance: string;
    inventory: Record<InventoryItemName, string>;
    wardrobe: Record<BumpkinItem, number>;
  };
  announcements: Announcements;
  prices: {
    sfl: {
      usd: number;
      timestamp: number;
    } | null;
  };
  auctionResults?: AuctionResults;
  moderation: Moderation;
  saveQueued: boolean;
  linkedWallet?: string;
  wallet?: string;
  nftId?: number;
  paused?: boolean;
  verified?: boolean;
  purchases: Purchase[];
  discordId?: string;
  socialDetails?: SocialDetails;
  oauthNonce: string;
  data: Partial<Record<StateMachineStateName, any>>;
  rawToken?: string;
  visitorId?: number;
  visitorState?: GameState;
  visitorNftId?: number;
  // Stash for the visitor's own socialDetails while they're on another
  // farm. Cleared into `socialDetails` on END_VISIT so we don't leak
  // their email through the LinkedAccounts UI while visiting, and don't
  // need a refetch on the way back.
  visitorSocialDetails?: SocialDetails;
  // The farm whose visit last failed (landToVisitNotFound), so a URL re-check
  // never retries it on its own.
  failedVisitLandId?: number;
  hasHelpedPlayerToday?: boolean;
  totalHelpedToday?: number;
  method?: "google" | "wallet" | "wechat";
  accountTradedAt?: string;
  /**
   * Every item the API has refused to withdraw under the marketplace
   * cooldown, merged across attempts, so the withdraw screens can mark them.
   * Purchase history isn't in game state, so this only fills in on failure.
   */
  withdrawCooldowns?: WithdrawCooldowns;
  /** The blocked items from the most recent rejection, for the error panel. */
  blockedWithdrawal?: WithdrawCooldowns;
  onChainRaffleReward?: RaffleSnapshotWinner;
  banReason?: string;
  banMessage?: string;
}

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

export function isAccountTradedWithin90Days(context: Context): boolean {
  const tradedAt = context?.accountTradedAt;
  if (!tradedAt) return false;
  const tradedAtMs = new Date(tradedAt).getTime();
  return Date.now() - tradedAtMs < NINETY_DAYS_MS;
}

export function getAccountTradedRestrictionSecondsLeft(
  context: Context,
): number {
  const tradedAt = context.accountTradedAt;
  if (!tradedAt) return 0;
  const tradedAtMs = new Date(tradedAt).getTime();
  const endMs = tradedAtMs + NINETY_DAYS_MS;
  const leftMs = endMs - Date.now();
  return Math.max(0, leftMs / 1000);
}

export type Moderation = {
  muted: {
    mutedAt: number;
    mutedBy: number;
    reason: string;
    mutedUntil: number;
  }[];
  kicked: {
    kickedAt: number;
    kickedBy: number;
    reason: string;
  }[];
};

type CommunityEvent = {
  type: "COMMUNITY_UPDATE";
  game: GameState;
};

/** Another tab or device loaded a session for this farm (via the social room). */
type SessionReplacedEvent = {
  type: "SESSION_REPLACED";
};

type BuyBlockBucksEvent = {
  type: "BUY_GEMS";
  currency: Currency;
  amount: number;
};

type UpdateBlockBucksEvent = {
  type: "UPDATE_GEMS";
  amount: number;
  /** Coins to add (e.g. from Xsolla starter pack) */
  coins?: number;
};

type LandscapeEvent = {
  placeable?: LandscapingPlaceableType;
  action?: GameEventName<PlacementEvent>;
  type: "LANDSCAPE";
  requirements?: {
    coins: number;
    ingredients: Inventory;
  };
  multiple?: boolean;
  maximum?: number;
  location: PlaceableLocation;
};

type VisitEvent = {
  type: "VISIT";
  landId: number;
};

type BuySFLEvent = {
  type: "BUY_SFL";
  maticAmount: string;
  amountOutMin: string;
};

type DepositEvent = {
  type: "DEPOSIT";
  itemIds: number[];
  itemAmounts: string[];
  wearableIds: number[];
  wearableAmounts: number[];
  budIds: number[];
  petIds: number[];
};

type DepositFlowerFromLinkedWalletEvent = {
  type: "DEPOSIT_FLOWER_FROM_LINKED_WALLET";
  amount: bigint;
  depositAddress: `0x${string}`;
  selectedNetwork: NetworkOption;
};

type DepositSFLFromLinkedWalletEvent = {
  type: "DEPOSIT_SFL_FROM_LINKED_WALLET";
  amount: bigint;
  depositAddress: `0x${string}`;
  selectedNetwork: NetworkOption;
};

type UpdateEvent = {
  type: "UPDATE";
  state: GameState;
};

type SellMarketResourceEvent = {
  type: "SELL_MARKET_RESOURCE";
  item: TradeableName;
  pricePerUnit: number;
};

export type UpdateUsernameEvent = {
  type: "UPDATE_USERNAME";
  username: string;
};

/**
 * Pushes the gameState returned by the `layout.applied` effect into the
 * machine. Layout effects are posted outside the machine (they must work from
 * `landscaping`, which has no effect states — see actions/layoutEffects.ts),
 * so this assign is the only machine wiring they need. Pending actions are
 * always flushed before the effect is posted, so nothing is replayed on top.
 */
export type LayoutAppliedEvent = {
  type: "LAYOUT_APPLIED";
  state: GameState;
};

/**
 * The landscaping draft was committed; `state` is the server's farm. With
 * `nextLocation` the player is switching interior floors: the floor they left
 * was just saved and landscaping continues on the new one.
 */
export type ArrangementSavedEvent = {
  type: "ARRANGEMENT_SAVED";
  state: GameState;
  nextLocation?: PlaceableLocation;
};

/** A clean draft moved to another surface (no round trip needed). */
export type SurfaceChangedEvent = {
  type: "SURFACE_CHANGED";
  location: PlaceableLocation;
};

/** The server refused the draft; the HUD lists/highlights the conflicts. */
export type ArrangementRejectedEvent = {
  type: "ARRANGEMENT_REJECTED";
  conflicts: ArrangementConflict[];
};

type PostEffectEvent = {
  type: "POST_EFFECT";
  effect: Effect;
  authToken: string;
};

type TransactEvent = {
  type: "TRANSACT";
  transaction: TransactionName;
  request: any;
};

export type BlockchainEvent =
  | { type: "SAVE" }
  | TransactEvent
  | CommunityEvent
  | SessionReplacedEvent
  | SellMarketResourceEvent
  | { type: "REFRESH" }
  | { type: "DAILY_RESET" }
  | { type: "ACKNOWLEDGE" }
  | { type: "CONTINUE"; id?: string }
  | { type: "RESET" }
  | { type: "DEPOSIT" }
  | { type: "PAUSE" }
  | { type: "PLAY" }
  | { type: "REVEAL" }
  | { type: "SKIP_MIGRATION" }
  | { type: "END_VISIT" }
  | { type: "PERSONHOOD_FINISHED"; verified: boolean }
  | { type: "PERSONHOOD_CANCELLED" }
  | GameEvent
  | LandscapeEvent
  | VisitEvent
  | BuySFLEvent
  | BuyBlockBucksEvent
  | UpdateBlockBucksEvent
  | DepositEvent
  | UpdateEvent
  | UpdateUsernameEvent
  | LayoutAppliedEvent
  | ArrangementSavedEvent
  | ArrangementRejectedEvent
  | SurfaceChangedEvent
  | PostEffectEvent
  | { type: "EXPAND" }
  | { type: "SAVE_SUCCESS" }
  | { type: "SAVE_ERROR" }
  | { type: "UPGRADE" }
  | { type: "CLOSE" }
  | { type: "RANDOMISE" }
  | DepositFlowerFromLinkedWalletEvent
  | DepositSFLFromLinkedWalletEvent
  | { type: StateMachineVisitEffectName }
  | Effect; // Test only

/**
 * Emitted to `service.on("EVENT_REJECTED", ...)` listeners when the reducer
 * behind a game event throws. The event is dropped - nothing is applied or
 * queued for saving - and the machine stays where it is.
 */
export type EventRejectedEvent = {
  type: "EVENT_REJECTED";
  event: GameEvent;
  error: unknown;
};

type TransitionsConfig<
  TContext extends Context,
  TEvent extends BlockchainEvent,
> = XStateTransitionsConfig<
  TContext,
  TEvent,
  ProvidedActor,
  ParameterizedObject,
  ParameterizedObject,
  string,
  EventRejectedEvent,
  any
>;

/** What an invoked promise is given: the context and event it started from. */
type InvokeInput<TEvent = BlockchainEvent> = {
  context: Context;
  event: TEvent;
};

/** The arguments of a guard or action on an invoke's `onDone`. */
type DoneArgs = { context: Context; event: DoneActorEvent<any> };

/** What an invoke resolved with, read from its done event. */
const getEventOutput = (event: unknown) =>
  (event as DoneActorEvent<any>).output;

/**
 * What went wrong: a failed invoke carries it as `error`, the landscaping
 * machine's SAVE_ERROR as `data`.
 */
const getEventError = (event: unknown) => {
  const { error, data } = event as { error?: any; data?: any };

  return error ?? data;
};

/**
 * `assign` for the reducers behind game events. A reducer throws when its
 * event is not allowed: nothing is assigned and the failure is emitted as
 * EVENT_REJECTED instead.
 */
const assignGameEvent = <TGameEvent extends GameEvent>(
  assigner: (args: { context: Context; event: TGameEvent }) => Partial<Context>,
) =>
  enqueueActions<
    Context,
    TGameEvent,
    undefined,
    BlockchainEvent,
    ProvidedActor,
    ParameterizedObject,
    ParameterizedObject,
    string,
    EventRejectedEvent
  >(({ context, event, enqueue }) => {
    let assigned: Partial<Context>;

    try {
      assigned = assigner({ context, event });
    } catch (error) {
      enqueue.emit({ type: "EVENT_REJECTED", event, error });
      return;
    }

    enqueue.assign(() => assigned);
  });

type PlayingEventHandlerOptions = {
  /** When true (own farm only), queue an autosave as soon as the event is applied. */
  immediateSave?: boolean;
};

const playingEventHandler = (
  eventName: string,
  options?: PlayingEventHandlerOptions,
) => {
  const immediateSave = options?.immediateSave === true;
  return {
    [eventName]: [
      // The API has flagged non-stop play (`captcha.required` on the game
      // state) - block the event and send them into the captcha state.
      {
        target: "#captcha",
        guard: ({ context }: { context: Context }) =>
          !context.visitorId && !!context.state.captcha?.required,
      },
      {
        ...(immediateSave ? { target: "autosaving" as const } : {}),
        actions: assignGameEvent<PlayingEvent | VisitingEvent>(
          ({ context, event }) => {
            const createdAt = new Date();

            const result = processEvent({
              state: context.state,
              action: event,
              announcements: context.announcements,
              farmId: context.farmId,
              visitorState: context.visitorState,
              createdAt: createdAt.getTime(),
            });

            let actions = [
              ...context.actions,
              {
                ...event,
                createdAt,
              },
            ];

            // Filter out any local only actions so we don't persist them
            actions = actions.filter(
              (action) =>
                !Object.keys(LOCAL_VISITING_EVENTS).includes(action.type),
            );

            if (Array.isArray(result)) {
              const [state, visitorState] = result;
              return {
                state,
                actions,
                visitorState,
              };
            }

            return {
              state: result,
              actions,
            };
          },
        ),
      },
    ],
  };
};

// // For each game event, convert it to an XState event + handler
const GAME_EVENT_HANDLERS: TransitionsConfig<Context, BlockchainEvent> =
  Object.keys(PLAYING_EVENTS).reduce(
    (events, eventName) => ({
      ...events,
      ...playingEventHandler(eventName),
    }),
    {},
  );

/** Same as `GAME_EVENT_HANDLERS` but enters `autosaving` after each successful event (own farm / `playing` only). */
const PLAYING_GAME_EVENT_HANDLERS: TransitionsConfig<Context, BlockchainEvent> =
  Object.keys(PLAYING_EVENTS).reduce(
    (events, eventName) => ({
      ...events,
      ...playingEventHandler(eventName), // previously true, set to false for now
    }),
    {},
  );

const VISITING_EVENT_HANDLERS: TransitionsConfig<Context, BlockchainEvent> =
  Object.keys(VISITING_EVENTS).reduce(
    (events, eventName) => ({
      ...events,
      ...playingEventHandler(eventName),
    }),
    {},
  );

function createPlacementEventHandlers(
  immediateSave: boolean,
): TransitionsConfig<Context, BlockchainEvent> {
  return [
    ...Object.keys(PLACEMENT_EVENTS),
    "biome.bought",
    "biome.applied",
  ].reduce(
    (events, eventName) => ({
      ...events,
      [eventName]: [
        // The API has flagged non-stop play (`captcha.required` on the game
        // state) - block the event and send them into the captcha state.
        {
          target: "#captcha",
          guard: ({ context }: { context: Context }) =>
            !context.visitorId && !!context.state.captcha?.required,
        },
        {
          ...(immediateSave ? { target: "autosaving" as const } : {}),
          actions: assignGameEvent<PlacementEvent>(({ context, event }) => {
            const createdAt = new Date();

            return {
              state: processEvent({
                state: context.state as GameState,
                action: event,
                farmId: context.farmId,
                createdAt: createdAt.getTime(),
              }) as GameState,
              actions: [
                ...context.actions,
                {
                  ...event,
                  createdAt,
                },
              ],
            };
          }),
        },
      ],
    }),
    {},
  );
}

const PLACEMENT_EVENT_HANDLERS = createPlacementEventHandlers(false); // previously true, set to false for now

/**
 * While landscaping the farm, placement edits go to the draft (never
 * autosaved) and live events (purchases, biome) to both the draft and its
 * base plus the autosave queue. Other locations keep the streamed path: every
 * event is live there. See lib/landscapingDraft.ts.
 */
function createLandscapingEventHandlers(): TransitionsConfig<
  Context,
  BlockchainEvent
> {
  return [
    ...Object.keys(PLACEMENT_EVENTS),
    ...PERSON_PLACEMENT_EVENT_NAMES,
    "biome.bought",
    "biome.applied",
  ].reduce(
    (events, eventName) => ({
      ...events,
      [eventName]: [
        {
          target: "#captcha",
          guard: ({ context }: { context: Context }) =>
            !context.visitorId && !!context.state.captcha?.required,
        },
        {
          guard: ({
            context,
            event,
          }: {
            context: Context;
            event: PlacementEvent;
          }) => isDraftEvent(event.type, context.landscapingLocation),
          actions: assignGameEvent<PlacementEvent>(({ context, event }) =>
            applyDraftEvent(context, event, context.farmId, new Date()),
          ),
        },
        {
          actions: assignGameEvent<PlacementEvent>(({ context, event }) =>
            applyLiveEvent(context, event, context.farmId, new Date()),
          ),
        },
      ],
    }),
    {},
  );
}

const LANDSCAPING_EVENT_HANDLERS = createLandscapingEventHandlers();

const EFFECT_EVENT_HANDLERS: TransitionsConfig<Context, BlockchainEvent> =
  getKeys(STATE_MACHINE_EFFECTS).reduce(
    (events, eventName) => ({
      ...events,
      [eventName]: {
        target: STATE_MACHINE_EFFECTS[eventName],
      },
    }),
    {},
  );

// A complete server farm supersedes any flower state kept after a failed replay.
const replaceSavedFarm = (
  state: GameState,
  unconfirmedFlowerBeds?: Context["unconfirmedFlowerBeds"],
) => ({ state, actions: [], unconfirmedFlowerBeds });

const EFFECT_STATES = Object.values(STATE_MACHINE_EFFECTS).reduce(
  (states, stateName) => ({
    ...states,
    [`${stateName}Success`]: {
      on: {
        CONTINUE: [
          {
            target: "visiting",
            guard: ({ context }: { context: Context }) => !!context.visitorId,
          },
          { target: "notifying" },
        ],
      },
    },
    [`${stateName}Failed`]: {
      on: {
        CONTINUE: [
          {
            target: "visiting",
            guard: ({ context }: { context: Context }) => !!context.visitorId,
          },
          { target: "notifying" },
        ],
        REFRESH: [
          {
            target: "visiting",
            guard: ({ context }: { context: Context }) => !!context.visitorId,
          },
          { target: "notifying" },
        ],
      },
    },
    [stateName]: {
      entry: "setTransactionId",
      invoke: {
        src: fromPromise(
          async ({ input }: { input: InvokeInput<PostEffectEvent> }) => {
            const { context, event } = input;
            const { effect, authToken } = event;
            const effectToSend = sanitizeEffectForBackend(effect);

            if (context.actions.length > 0) {
              await autosave({
                farmId: Number(context.farmId),
                sessionId: context.sessionId as string,
                actions: context.actions,
                token: authToken ?? context.rawToken,
                fingerprint: context.fingerprint as string,
                deviceTrackerId: context.deviceTrackerId as string,
                transactionId: context.transactionId as string,
                state: context.state,
              });
            }

            const { gameState, data } = await postEffect({
              farmId: Number(context.farmId),
              effect: effectToSend,
              token: authToken ?? context.rawToken,
              transactionId: context.transactionId as string,
              // A pruned reply would merge into the old optimistic farm.
              // Ask for the full snapshot before retiring any stale markers.
              state: context.unconfirmedFlowerBeds?.size
                ? undefined
                : context.state,
            });

            if (context.visitorId) {
              return {
                state: makeGame(data.visitedFarmState),
                data,
              };
            }

            return { state: gameState, data };
          },
        ),
        input: ({ context, event }: InvokeInput) => ({ context, event }),
        onDone: [
          {
            target: "onChainRaffleAcknowledgment",
            guard: ({ event }: DoneArgs) => {
              if (stateName !== "claimingAuctionRaffle") return false;
              if (event.output.state.transaction) return false;
              const prize = event.output.effect?.prize as
                | RaffleSnapshotWinner
                | undefined;
              if (!prize?.onChain) return false;
              return !!prize;
            },
            actions: [
              assign(({ context, event }: DoneArgs) => {
                const prize = event.output.effect
                  ?.prize as RaffleSnapshotWinner;
                return {
                  ...replaceSavedFarm(
                    event.output.state,
                    context.visitorId
                      ? context.unconfirmedFlowerBeds
                      : undefined,
                  ),
                  onChainRaffleReward: prize,
                  linkedWallet:
                    event.output.data?.linkedWallet ?? context.linkedWallet,
                  nftId: event.output.data?.nftId ?? context.nftId,
                  farmAddress:
                    event.output.data?.farmAddress ?? context.farmAddress,
                  // Effects run while visiting another farm return the
                  // visited farm's response payload. Never let that
                  // overwrite socialDetails — visitor's own value is
                  // stashed in `visitorSocialDetails` and restored on
                  // END_VISIT, so we just leave the active field alone.
                  socialDetails: context.visitorId
                    ? context.socialDetails
                    : resolveSocialDetails(
                        event.output.data,
                        context.socialDetails,
                      ),
                  data: { ...context.data, [stateName]: event.output.data },
                };
              }),
            ],
          },
          {
            target: `${stateName}Success`,
            guard: ({ event }: DoneArgs) => !event.output.state.transaction,
            actions: [
              assign(({ context, event }: DoneArgs) => {
                return {
                  ...replaceSavedFarm(
                    event.output.state,
                    context.visitorId
                      ? context.unconfirmedFlowerBeds
                      : undefined,
                  ),
                  linkedWallet:
                    event.output.data?.linkedWallet ?? context.linkedWallet,
                  nftId: event.output.data?.nftId ?? context.nftId,
                  farmAddress:
                    event.output.data?.farmAddress ?? context.farmAddress,
                  // Effects run while visiting another farm return the
                  // visited farm's response payload. Never let that
                  // overwrite socialDetails — visitor's own value is
                  // stashed in `visitorSocialDetails` and restored on
                  // END_VISIT, so we just leave the active field alone.
                  socialDetails: context.visitorId
                    ? context.socialDetails
                    : resolveSocialDetails(
                        event.output.data,
                        context.socialDetails,
                      ),
                  data: { ...context.data, [stateName]: event.output.data },
                };
              }),
            ],
          },
          // If there is a transaction on the gameState move into playing so that
          // the transaction flow can handle the rest of the flow
          {
            target: `notifying`,
            actions: [
              assign(({ context, event }: DoneArgs) =>
                replaceSavedFarm(
                  event.output.state,
                  context.visitorId ? context.unconfirmedFlowerBeds : undefined,
                ),
              ),
            ],
          },
        ],
        onError: {
          target: `${stateName}Failed`,
          actions: "assignErrorMessage",
        },
      },
    },
  }),
  {},
);

const VISIT_EFFECT_EVENT_HANDLERS: TransitionsConfig<Context, BlockchainEvent> =
  getKeys(STATE_MACHINE_VISIT_EFFECTS).reduce(
    (events, eventName) => ({
      ...events,
      [eventName]: {
        target: STATE_MACHINE_VISIT_EFFECTS[eventName],
      },
    }),
    {},
  );

const VISIT_EFFECT_STATES = Object.values(STATE_MACHINE_VISIT_EFFECTS).reduce(
  (states, stateName) => ({
    ...states,
    [`${stateName}Success`]: {
      on: {
        CONTINUE: [{ target: "visiting" }],
      },
    },
    [`${stateName}Failed`]: {
      on: {
        CONTINUE: [{ target: "visiting" }],
        REFRESH: [{ target: "visiting" }],
      },
    },
    [stateName]: {
      entry: "setTransactionId",
      invoke: {
        src: fromPromise(
          async ({ input }: { input: InvokeInput<PostEffectEvent> }) => {
            const { context, event } = input;
            const { effect, authToken } = event;

            if (!context.visitorState || !context.visitorId) {
              throw new Error("Visitor state and/or visitor id are required");
            }

            if (context.actions.length > 0) {
              await autosave({
                farmId: Number(context.visitorId),
                sessionId: context.sessionId as string,
                actions: context.actions,
                token: authToken ?? context.rawToken,
                fingerprint: context.fingerprint as string,
                deviceTrackerId: context.deviceTrackerId as string,
                transactionId: context.transactionId as string,
                state: context.visitorState,
              });
            }

            const { gameState, data } = await postEffect({
              farmId: Number(context.visitorId),
              effect,
              token: authToken ?? context.rawToken,
              transactionId: context.transactionId as string,
              state: context.visitorState,
            });

            if (event.effect.type === "farm.followed") {
              return {
                state: context.state,
                data,
                visitorState: gameState,
              };
            }

            const { visitedFarmState, ...rest } = data;

            return {
              state: mergeLocalVisitProgress(
                makeGame(visitedFarmState),
                context.state,
              ),
              data: rest,
              visitorState: gameState,
            };
          },
        ),
        input: ({ context, event }: InvokeInput) => ({ context, event }),
        onDone: [
          {
            target: `${stateName}Success`,
            guard: ({ event }: DoneArgs) => !event.output.state.transaction,
            actions: [
              assign(({ context, event }: DoneArgs) => {
                const { hasHelpedPlayerToday, totalHelpedToday, ...rest } =
                  event.output.data;

                return {
                  actions: [],
                  state: event.output.state,
                  linkedWallet:
                    event.output.data?.linkedWallet ?? context.linkedWallet,
                  nftId: event.output.data?.nftId ?? context.nftId,
                  farmAddress:
                    event.output.data?.farmAddress ?? context.farmAddress,
                  // Intentionally do NOT touch socialDetails here: the
                  // payload is the visited farm's response, and merging
                  // any `socialDetails` field would leak/clobber the
                  // visitor's own identity in context.
                  data: { ...context.data, [stateName]: rest },
                  visitorState: event.output.visitorState,
                  hasHelpedPlayerToday,
                  totalHelpedToday,
                };
              }),
            ],
          },
          {
            target: "visiting",
            actions: [
              assign(({ context, event }: DoneArgs) => ({
                actions: [],
                state: event.output.state,
                visitorState: event.output.visitorState,
                hasHelpedPlayerToday:
                  event.output.data?.hasHelpedPlayerToday ??
                  context.hasHelpedPlayerToday,
                totalHelpedToday:
                  event.output.data?.totalHelpedToday ??
                  context.totalHelpedToday,
              })),
            ],
          },
        ],
        onError: {
          target: `${stateName}Failed`,
          actions: "assignErrorMessage",
        },
      },
    },
  }),
  {},
);

export type BlockchainState = {
  value:
    | "loading"
    | "loadLandToVisit"
    | "landToVisitNotFound"
    | "visiting"
    | "gameRules"
    | "portalling"
    | "introduction"
    | "welcome"
    | "termsAndConditions"
    | "gems"
    | "communityCoin"
    | "referralRewards"
    | "referrals"
    | "dailyReward"
    | "playing"
    | "autosaving"
    | "buyingSFL"
    | "calendarEvent"
    | "weatherEvent"
    | "revealing"
    | "revealed"
    | "genieRevealed"
    | "beanRevealed"
    | "error"
    | "refreshing"
    | "swarming"
    | "captcha"
    | "mailbox"
    | "transacting"
    | "depositing"
    | "landscaping"
    | "vip"
    | "promo"
    | "sellMarketResource"
    | "priceChanged"
    | "buds"
    | "airdrop"
    | "onChainRaffleAcknowledgment"
    | "offers"
    | "marketplaceSale"
    | "tradesCleared"
    | "coolingDown"
    | "buyingBlockBucks"
    | "auctionResults"
    | "claimAuction"
    | "refundAuction"
    | "blacklisted"
    | "somethingArrived"
    | "seasonChanged"
    | "dailyReset"
    | "dailyResetting"
    | "randomising"
    | "competition"
    | "jinAirdrop"
    | "linkWallet"
    | "starterOffer"
    | StateMachineStateName
    | StateMachineVisitStateName
    | StateNameWithStatus; // TEST ONLY
  context: Context;
};

export type StateKeys = keyof Omit<BlockchainState, "context">;
export type StateValues = BlockchainState[StateKeys];

export type MachineState = SnapshotFrom<ReturnType<typeof startGame>>;

/** Stable selectors for `useSelector` with `@xstate/react` (constant function identity). */
export const selectGameState = (state: MachineState) => state.context.state;
export const selectVerified = (state: MachineState) => state.context.verified;

/**
 * The running game machine. `send` checks the event name; fields that
 * `BlockchainEvent` does not declare for that event are let through unchecked.
 */
export type MachineInterpreter = ActorRef<
  MachineState,
  BlockchainEvent | { type: BlockchainEvent["type"]; [key: string]: any },
  EventRejectedEvent
>;

export const saveGame = async (
  context: Context,
  event: any,
  farmId: number,
  rawToken: string,
) => {
  const saveAt = new Date();

  // Skip autosave when no actions were produced or if playing ART_MODE.
  // `skipped` lets the landscaping state tell this apart from a real save:
  // `farm` here is the local state, which mid-landscaping is the draft.
  if (context.actions.length === 0 || ART_MODE) {
    return {
      verified: true,
      saveAt,
      farm: context.state,
      announcements: context.announcements,
      skipped: true,
    };
  }

  const { verified, farm, announcements } = await autosave({
    farmId,
    sessionId: context.sessionId as string,
    actions: context.actions,
    token: rawToken,
    fingerprint: context.fingerprint as string,
    deviceTrackerId: context.deviceTrackerId as string,
    transactionId: context.transactionId as string,
    state: context.state,
  });

  // None of the actions had to be sent, so there is no farm to take over
  if (!farm) {
    return {
      verified,
      saveAt,
      farm: context.state,
      announcements: context.announcements,
      skipped: true,
    };
  }

  return {
    saveAt,
    verified,
    farm,
    announcements,
  };
};

/** Actions that occurred since the server request */
const getRecentActions = (context: Context, save: any) =>
  context.actions.filter(
    (action) => action.createdAt.getTime() > save.saveAt.getTime(),
  );

const replayRecentActions = (context: Context, save: any) =>
  replayActions({
    farm: save.farm,
    // While landscaping, `state` is the draft; the actions are in `baseState`
    localState: context.baseState ?? context.state,
    visitorState: context.visitorState,
    actions: getRecentActions(context, save),
    announcements: context.announcements,
    farmId: context.farmId,
  });

/**
 * When retiring actions without installing a server farm, keep the affected
 * plantings unconfirmed: the local state cannot establish their saved yield.
 */
const clearActionsWithoutSavedFarm = (context: Context) => {
  let beds: Set<string> | undefined;
  for (const action of context.actions) {
    if (action.type === "flower.planted") {
      beds ??= new Set(context.unconfirmedFlowerBeds);
      beds.add(action.id);
    }
  }
  return {
    actions: [],
    unconfirmedFlowerBeds: beds ?? context.unconfirmedFlowerBeds,
  };
};

/** `save` is what `saveGame` resolved with. */
const handleSuccessfulSave = (context: Context, save: any) => {
  const isVisiting = !!context.visitorId;

  if (getRecentActions(context, save).length === 0) {
    return {
      state: isVisiting ? context.state : save.farm,
      visitorState: context.visitorState,
      saveQueued: false,
      actions: [],
      unconfirmedFlowerBeds: save.skipped
        ? context.unconfirmedFlowerBeds
        : undefined,
      announcements: save.announcements,
    };
  }

  const { state, visitorState, actions, rejected } = replayRecentActions(
    context,
    save,
  );
  let unconfirmedFlowerBeds = context.unconfirmedFlowerBeds;
  if (!save.skipped && !rejected) {
    unconfirmedFlowerBeds = undefined;
  } else if (rejected) {
    const beds = new Set(unconfirmedFlowerBeds);
    for (const action of context.actions) {
      if (
        action.type === "flower.planted" &&
        action.createdAt.getTime() <= save.saveAt.getTime()
      ) {
        beds.add(action.id);
      }
    }
    unconfirmedFlowerBeds = beds;
  }

  return {
    state,
    visitorState,
    actions,
    unconfirmedFlowerBeds,
    saveQueued: false,
    announcements: save.announcements,
  };
};

// Hashed eth 0 value
export const INITIAL_SESSION = "0x0";

export function startGame(authContext: AuthContext) {
  // A session is on its way: protected requests that fire before it lands
  // (the marketplace under /world mounts before the game has loaded) wait
  // for it rather than going out unsigned. Here, at construction, because
  // those requests start from child effects that run before the effect
  // that starts this machine.
  expectRequestTokens();

  return createMachine(
    {
      types: {} as {
        context: Context;
        events: BlockchainEvent;
        emitted: EventRejectedEvent;
      },
      id: "gameMachine",
      initial: "loading",
      context: {
        discordId: "123",
        farmId:
          CONFIG.NETWORK === "mainnet"
            ? (authContext.user.token?.farmId ?? 0)
            : Math.floor(Math.random() * 1000),
        rawToken: authContext.user.rawToken,
        actions: [],
        draftActions: [],
        state: EMPTY,
        linkedWallet: "0x123",
        sessionId: INITIAL_SESSION,
        announcements: {
          test: {
            content: [
              {
                text: "Test",
              },
            ],
            headline: "Test",
            from: "poppy",
          },
        },
        prices: {
          sfl: {
            timestamp: Date.now(),
            usd: 1.23,
          },
        },
        moderation: {
          muted: [],
          kicked: [],
        },
        saveQueued: false,
        verified: !CONFIG.API_URL,
        purchases: [],
        oauthNonce: "",
        data: {},
        accountTradedAt: "2026-02-15T12:00:00Z",
      },
      states: {
        ...EFFECT_STATES,
        ...VISIT_EFFECT_STATES,
        loading: {
          id: "loading",
          always: [
            {
              target: "error",
              guard: () => !!getError(),
              actions: assign({
                errorCode: () => getError() as ErrorCode,
              }),
            },
            {
              target: "notifying",
              guard: () => ART_MODE,
              // ART_MODE boots the offline farm, optionally shaped by the
              // PR-preview URL params (?fixture, ?patch, ?ls). See
              // lib/preview/previewLink.ts.
              actions: [
                () => applyPreviewLocalStorage(),
                assign({
                  state: () => getPreviewFarm(),
                }),
              ],
            },
          ],
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context } = input;
              const fingerprint = "X";

              const { connector } = getConnection(config);
              const language: LanguageCode =
                (localStorage.getItem("language") as LanguageCode) || "en";

              const response = await loadSession({
                token: authContext.user.rawToken as string,
                transactionId: context.transactionId as string,
                wallet: connector?.name,
                language,
              });

              // If no farm go no farms route

              setOnboardingComplete();

              return {
                farmId: Number(response.farmId),
                state: response.game,
                sessionId: response.sessionId,
                fingerprint,
                deviceTrackerId: response.deviceTrackerId,
                announcements: response.announcements,
                moderation: response.moderation,
                farmAddress: response.farmAddress,
                analyticsId: response.analyticsId,
                linkedWallet: response.linkedWallet,
                nftId: response.nftId,
                wallet: response.wallet,
                verified: response.verified,
                purchases: response.purchases,
                discordId: response.discordId,
                oauthNonce: response.oauthNonce,
                prices: response.prices,
                accountTradedAt: response.accountTradedAt,
                totalHelpedToday: response.totalHelpedToday,
                banReason: response.banReason,
                banMessage: response.banMessage,
                socialDetails: response.socialDetails,
              };
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: [
              {
                target: "loadLandToVisit",
                guard: () => window.location.href.includes("visit"),
                actions: ["assignGame"],
              },
              {
                target: "blacklisted",
                guard: ({ event }) => {
                  return event.output.state.ban.status === "permanent";
                },
                actions: assign(({ event }) => ({
                  banReason: event.output.banReason,
                  banMessage: event.output.banMessage,
                })),
              },
              {
                target: "portalling",
                guard: () => !!portalName,
                actions: ["assignGame"],
              },

              {
                target: "notifying",
                actions: ["assignGame", "assignUrl", "initialiseAnalytics"],
              },
            ],
            onError: [
              {
                target: "error",
                actions: "assignErrorMessage",
              },
            ],
          },
        },
        blacklisted: {},
        portalling: {
          id: "portalling",
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context } = input;
              const { token } = await portal({
                portalId: portalName as string,
                token: authContext.user.rawToken as string,
                farmId: context.farmId,
              });

              const redirect = getRedirect() as string;

              if (!isValidRedirect(redirect)) {
                throw new Error("Invalid redirect");
              }

              window.location.href = `${redirect}?jwt=${token}`;
            }),
            input: ({ context, event }) => ({ context, event }),
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        loadLandToVisit: {
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context, event } = input;
              // Autosave just in case. A failure here is a save error, not a
              // missing farm: tag it so onError keeps it off the not-found
              // path, which treats the queue as saved.
              if (context.actions.length > 0) {
                try {
                  await autosave({
                    farmId: Number(context.farmId),
                    sessionId: context.sessionId as string,
                    actions: context.actions,
                    token: authContext.user.rawToken as string,
                    fingerprint: context.fingerprint as string,
                    deviceTrackerId: context.deviceTrackerId as string,
                    transactionId: context.transactionId as string,
                    state: context.state,
                  });
                } catch (error) {
                  throw Object.assign(
                    error instanceof Error ? error : new Error(String(error)),
                    { autosaveFailed: true },
                  );
                }
              }

              let farmId: number;

              // We can enter this state two ways
              // 1. Directly on load if the url has a visit path (/visit)
              // 2. From a VISIT event passed back to the machine which will include a farmId in the payload

              if (!(event as VisitEvent).landId) {
                // Take the segment straight after `/visit/`, not the last one —
                // the visit routes have sub-paths (`/visit/1/home`,
                // `/visit/1/interior`, `/visit/1/level_one`), so popping the
                // last segment yields the surface name and parses to NaN.
                farmId = Number(
                  window.location.href.split("/visit/").pop()?.split("/")[0],
                );
              } else {
                farmId = (event as VisitEvent).landId;
              }

              // Tag a failed load with its farm so the not-found state knows
              // which visit failed.
              const visit = await loadGameStateForVisit(
                Number(farmId),
                authContext.user.rawToken as string,
              ).catch((error) => {
                throw Object.assign(
                  error instanceof Error ? error : new Error(String(error)),
                  { landId: farmId },
                );
              });

              const {
                visitedFarmState, // Their gameState
                visitorFarmState, // Your gameState
                hasHelpedPlayerToday,
                totalHelpedToday,
                visitorId,
                visitedFarmNftId,
              } = visit;

              return {
                state: visitedFarmState,
                farmId,
                hasHelpedPlayerToday,
                totalHelpedToday,
                visitorId,
                visitorState: visitorFarmState,
                visitedFarmNftId,
              };
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: {
              target: "visiting",
              actions: assign({
                state: ({ event }) => event.output.state,
                farmId: ({ event }) => event.output.farmId,
                visitorId: ({ event }) => event.output.visitorId,
                visitorState: ({ event }) => event.output.visitorState,
                // This visit response includes a fresh copy of the player's
                // farm. A failed visit only stashes local state; keep its marker.
                unconfirmedFlowerBeds: () => undefined,
                nftId: ({ event }) => event.output.visitedFarmNftId,
                visitorNftId: ({ context }) => context.nftId,
                // Stash the visitor's own socialDetails so the UI on the
                // visited farm can't read their email; restored by END_VISIT.
                // Preserve any existing stash so a visit-to-visit hop (without
                // END_VISIT in between) doesn't overwrite the original value
                // with the already-cleared `undefined`.
                visitorSocialDetails: ({ context }) =>
                  context.visitorSocialDetails ?? context.socialDetails,
                socialDetails: () => undefined,
                hasHelpedPlayerToday: ({ event }) =>
                  event.output.hasHelpedPlayerToday,
                totalHelpedToday: ({ event }) => event.output.totalHelpedToday,
                actions: () => [],
              }),
            },
            onError: [
              {
                // Same as a failed `autosaving`: the queue never reached the
                // server, so show the save error rather than "not found".
                target: "error",
                guard: ({ event }) => !!(event.error as any)?.autosaveFailed,
                actions: "assignErrorMessage",
              },
              {
                target: "landToVisitNotFound",
                actions: assign({
                  failedVisitLandId: ({ event }) =>
                    (event.error as any)?.landId,
                }),
              },
            ],
          },
        },
        landToVisitNotFound: {
          entry: assign(({ context }) =>
            context.visitorId
              ? { state: EMPTY }
              : {
                  // The failed visit started from the player's own farm (a
                  // link, or a direct load). Keep that farm the way
                  // `visiting` does, so END_VISIT can bring it back.
                  visitorId: context.farmId,
                  visitorState: context.state,
                  visitorNftId: context.nftId,
                  visitorSocialDetails: context.socialDetails,
                  socialDetails: undefined,
                  state: EMPTY,
                  // loadLandToVisit already autosaved these; a second VISIT
                  // from here must not send them again.
                  ...clearActionsWithoutSavedFarm(context),
                },
          ),
          on: {
            VISIT: {
              target: "loadLandToVisit",
            },
            END_VISIT: {
              target: "playing",
              actions: "endVisit",
            },
          },
        },
        visiting: {
          on: {
            ...VISIT_EFFECT_EVENT_HANDLERS,
            ...VISITING_EVENT_HANDLERS,
            SAVE: {
              target: "autosaving",
            },
            VISIT: {
              target: "loadLandToVisit",
            },
            END_VISIT: {
              target: "playing",
              actions: "endVisit",
            },
          },
        },
        notifying: {
          always: [
            // The T&C gate must stay first - the player cannot see anything
            // else until they have accepted the current terms.
            {
              target: "termsAndConditions",
              guard: ({ context }) =>
                !hasAcknowledgedTcs({ game: context.state, now: Date.now() }),
            },
            {
              target: "welcome",
              guard: ({ context }) => {
                const isNew =
                  context.state.createdAt > new Date("2026-01-28").getTime();
                return (
                  isNew && !context.state.farmActivity["welcome Bonus Claimed"]
                );
              },
            },
            {
              target: "introduction",
              guard: ({ context }) => {
                return (
                  context.state.bumpkin?.experience === 0 &&
                  !getIntroductionRead()
                );
              },
            },
            {
              target: "starterOffer",
              guard: ({ context }) => {
                if (getStarterOfferShown(context.farmId)) return false;
                const now = Date.now();
                const createdAt = context.state.createdAt;
                const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
                const thirtyMinsMs = 30 * 60 * 1000;
                const accountLessThan7Days = createdAt > now - sevenDaysMs;
                const accountOlderThan30Mins = createdAt < now - thirtyMinsMs;
                const noPurchaseYet = context.purchases.length === 0;
                return (
                  accountLessThan7Days &&
                  accountOlderThan30Mins &&
                  noPurchaseYet
                );
              },
            },

            {
              target: "gems",
              guard: ({ context }) => {
                return !!context.state.inventory["Block Buck"]?.gte(1);
              },
            },

            {
              target: "communityCoin",
              guard: ({ context }) => {
                return !!context.state.inventory["Community Coin"]?.gte(1);
              },
            },

            // TODO - FIX
            // {
            //   target: "mailbox",
            //   guard: ({ context }) =>
            //     hasUnreadMail(context.announcements, context.state.mailbox),
            // },
            {
              target: "swarming",
              guard: () => isSwarming(),
            },
            {
              target: "vip",
              guard: ({ context }) => {
                const isNew = context.state.bumpkin.experience < 100;

                // Don't show for new players
                if (isNew) return false;

                // Wow, they haven't seen the VIP promo in 1 month
                const readAt = getVipRead();
                if (
                  !hasVipAccess({
                    game: context.state,
                    type: "full",
                    now: Date.now(),
                  }) &&
                  (!readAt ||
                    readAt.getTime() <
                      Date.now() - 1 * 31 * 24 * 60 * 60 * 1000)
                ) {
                  return true;
                }

                const vip = context.state.vip;

                // Show them a reminder if it is expiring in 3 days
                const isExpiring =
                  vip &&
                  vip.expiresAt &&
                  !hasLifetimeFarmerBanner(context.state) &&
                  vip.expiresAt < Date.now() + 3 * 24 * 60 * 60 * 1000 &&
                  // Haven't read since expiry approached
                  (readAt?.getTime() ?? 0) <
                    vip.expiresAt - 3 * 24 * 60 * 60 * 1000;

                if (isExpiring) return true;

                const hasExpired =
                  vip &&
                  vip.expiresAt &&
                  !hasLifetimeFarmerBanner(context.state) &&
                  vip.expiresAt < Date.now() &&
                  // Hasn't read since expired
                  (readAt?.getTime() ?? 0) < vip.expiresAt;

                if (hasExpired) return true;

                return false;
              },
            },

            {
              target: "referralRewards",
              guard: ({ context }) => {
                return !!context.state.referrals?.rewards;
              },
            },

            {
              target: "referrals",
              guard: ({ context }) => {
                const experience = context.state.bumpkin?.experience ?? 0;
                const ascension = getAscensionLevel({
                  experience,
                  ascensionLevel: context.state.island.ascensionLevel ?? 0,
                });

                // Only show once the player is level 10 or above
                if (
                  !meetsLevelRequirement(ascension, { ascension: 0, level: 10 })
                )
                  return false;

                const lastRead = getReferralsAnnouncementLastRead();
                const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

                // Show if never shown, or last shown more than 30 days ago
                if (!lastRead) return true;
                return lastRead.getTime() < Date.now() - thirtyDaysMs;
              },
            },

            {
              target: "somethingArrived",
              guard: ({ context }) => !!context.revealed,
            },

            {
              target: "seasonChanged",
              guard: ({ context }) => {
                return (
                  context.state.island.type !== "basic" &&
                  (context.state.island.upgradedAt ?? 0) <
                    context.state.season.startedAt &&
                  context.state.season.startedAt !==
                    getLastTemperateSeasonStartedAt()
                );
              },
            },

            {
              target: "calendarEvent",
              guard: ({ context }) => {
                const game = context.state;

                const activeEvent = getActiveCalendarEvent({
                  calendar: game.calendar,
                });

                if (!activeEvent) return false;

                const isAcknowledged =
                  game?.calendar[activeEvent as SeasonalEventName]
                    ?.acknowledgedAt;

                return !isAcknowledged;
              },
            },

            {
              target: "weatherEvent",
              guard: ({ context }) =>
                !context.visitorState &&
                !!getUnacknowledgedWeather({
                  game: context.state,
                  now: Date.now(),
                }),
            },

            {
              target: "competition",
              guard: () => false,
            },

            {
              target: "linkWallet",
              guard: ({ context }) => {
                return context.method === "wechat" && !context.linkedWallet;
              },
            },

            {
              target: "roninMigration",
              guard: ({ context }) => {
                if (isWaypointWalletDisabled()) return false;
                if (getRoninWaypointPopupShown()) return false;
                if (context.wallet === "Ronin Stash") return false;

                return isRoninWallet(context.wallet);
              },
            },

            {
              target: "dailyReward",
              guard: ({ context }) => {
                // If already acknowledged in last 24 hours, don't show
                const lastAcknowledged = getDailyRewardLastAcknowledged();
                if (
                  lastAcknowledged &&
                  lastAcknowledged.toISOString().slice(0, 10) ===
                    new Date().toISOString().slice(0, 10)
                ) {
                  return false;
                }

                return isDailyRewardReady({
                  bumpkinExperience: context.state.bumpkin?.experience ?? 0,
                  ascensionLevel: context.state.island.ascensionLevel ?? 0,
                  dailyRewards: context.state.dailyRewards,
                  now: Date.now(),
                });
              },
            },

            // EVENTS THAT TARGET NOTIFYING OR LOADING MUST GO ABOVE THIS LINE

            // EVENTS THAT TARGET PLAYING MUST GO BELOW THIS LINE
            // {
            //   target: "promo",
            //   guard: ({ context }) => {
            //     return (
            //       context.state.bumpkin?.experience === 0 &&
            //       getPromoCode() === "crypto-com"
            //     );
            //   },
            // },
            {
              target: "airdrop",
              guard: ({ context }) => {
                const airdrop = context.state.airdrops?.find(
                  (airdrop) => !airdrop.coordinates,
                );

                return !!airdrop;
              },
            },

            {
              // auctionResults needs to be the last check as it transitions directly
              // to playing. It does not target notifying.
              target: "auctionResults",
              guard: ({ context }) => !!context.state.auctioneer.bid,
            },
            {
              target: "offers",
              guard: ({ context }) =>
                getKeys(context.state.trades.offers ?? {}).some(
                  (id) => !!context.state.trades.offers![id].fulfilledAt,
                ),
            },
            {
              target: "marketplaceSale",
              guard: ({ context }) =>
                getKeys(context.state.trades.listings ?? {}).some(
                  (id) => !!context.state.trades.listings![id].fulfilledAt,
                ),
            },
            {
              target: "tradesCleared",
              guard: ({ context }) => {
                return (
                  getKeys(context.state.trades.listings ?? {}).some(
                    (id) => !!context.state.trades.listings![id].clearedAt,
                  ) ||
                  getKeys(context.state.trades.offers ?? {}).some(
                    (id) => !!context.state.trades.offers![id].clearedAt,
                  )
                );
              },
            },

            {
              target: "jinAirdrop",
              guard: ({ context }) =>
                !!context.state.nfts?.ronin?.acknowledgedAt &&
                (context.state.inventory["Jin"] ?? new Decimal(0)).lt(1),
            },
            {
              target: "playing",
            },
          ],
        },

        vip: {
          on: {
            ACKNOWLEDGE: {
              target: "notifying",
            },
          },
        },
        starterOffer: {
          on: {
            CLOSE: {
              target: "playing",
            },
          },
        },
        roninMigration: {
          on: {
            ACKNOWLEDGE: {
              // The "shown" flag is persisted synchronously by the modal's
              // onClose BEFORE this event is sent (see RoninWaypointLoginModal).
              // It must be set before `notifying` re-evaluates its `always`
              // guards, otherwise this state re-enters and the popup needs two
              // clicks to dismiss.
              target: "notifying",
            },
          },
        },
        somethingArrived: {
          on: {
            ACKNOWLEDGE: {
              target: "notifying",
              actions: assign(() => ({
                revealed: undefined,
              })),
            },
          },
        },
        seasonChanged: {
          on: {
            ACKNOWLEDGE: {
              target: "notifying",
            },
          },
        },
        dailyReset: {
          on: {
            "daily.reset": (GAME_EVENT_HANDLERS as any)["daily.reset"],
            CONTINUE: {
              target: "dailyResetting",
            },
          },
        },
        dailyResetting: {
          entry: "setTransactionId",
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context, event } = input;
              const farmId = context.visitorId ?? context.farmId;
              const data = await saveGame(
                context,
                event,
                farmId,
                authContext.user.rawToken as string,
              );

              return data;
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: {
              // Re-run the announcement guards so any new-day modal can pop up
              target: "notifying",
              actions: assign(({ context, event }) =>
                handleSuccessfulSave(context, event.output),
              ),
            },
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        calendarEvent: {
          on: {
            "daily.reset": (GAME_EVENT_HANDLERS as any)["daily.reset"],
            "calendarEvent.acknowledged": (GAME_EVENT_HANDLERS as any)[
              "calendarEvent.acknowledged"
            ],
            ACKNOWLEDGE: {
              target: "notifying",
            },
            CONTINUE: {
              target: "autosaving",
            },
          },
        },
        weatherEvent: {
          on: {
            "weather.acknowledged": (GAME_EVENT_HANDLERS as any)[
              "weather.acknowledged"
            ],
            ACKNOWLEDGE: {
              target: "notifying",
            },
          },
        },
        promo: {
          on: {
            ACKNOWLEDGE: {
              target: "playing",
            },
          },
        },
        buds: {
          on: {
            ACKNOWLEDGE: {
              target: "playing",
            },
          },
        },

        mailbox: {
          on: {
            "message.read": (GAME_EVENT_HANDLERS as any)["message.read"],
            ACKNOWLEDGE: {
              target: "notifying",
            },
          },
        },
        airdrop: {
          on: {
            "airdrop.claimed": (GAME_EVENT_HANDLERS as any)["airdrop.claimed"],
            "purchase.claimed": (GAME_EVENT_HANDLERS as any)[
              "purchase.claimed"
            ],
            RESET: {
              target: "refreshing",
            },
            CLOSE: {
              target: "playing",
            },
          },
        },
        onChainRaffleAcknowledgment: {
          on: {
            CONTINUE: {
              target: "playing",
              actions: assign(() => ({ onChainRaffleReward: undefined })),
            },
          },
        },
        offers: {
          on: {
            "offer.claimed": (GAME_EVENT_HANDLERS as any)["offer.claimed"],
            RESET: {
              target: "refreshing",
            },
            CLOSE: {
              target: "playing",
            },
          },
        },
        marketplaceSale: {
          on: {
            "purchase.claimed": (GAME_EVENT_HANDLERS as any)[
              "purchase.claimed"
            ],
            "airdrop.claimed": (GAME_EVENT_HANDLERS as any)["airdrop.claimed"],
            RESET: {
              target: "refreshing",
            },
            CLOSE: {
              target: "playing",
            },
          },
        },
        tradesCleared: {
          on: {
            "trades.cleared": (GAME_EVENT_HANDLERS as any)["trades.cleared"],

            CLOSE: {
              target: "playing",
            },
          },
        },
        auctionResults: {
          entry: "setTransactionId",
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context } = input;
              const {
                user: { rawToken },
              } = authContext;

              const auctionResults = await getAuctionResults({
                farmId: Number(context.farmId),
                token: rawToken as string,
                auctionId: context.state.auctioneer.bid?.auctionId as string,
                transactionId: context.transactionId as string,
              });

              return { auctionResults };
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: [
              {
                target: "claimAuction",
                guard: ({ event }) =>
                  event.output.auctionResults.status === "winner",
                actions: assign(({ event }) => ({
                  auctionResults: event.output.auctionResults,
                })),
              },
              {
                target: "refundAuction",
                guard: ({ event }) =>
                  event.output.auctionResults.status === "loser" ||
                  event.output.auctionResults.status === "tiebreaker",
                actions: assign(({ event }) => ({
                  auctionResults: event.output.auctionResults,
                })),
              },
              {
                target: "playing",
              },
            ],
            onError: {
              target: "playing",
            },
          },
        },
        claimAuction: {
          on: {
            "auction.claimed": {
              target: STATE_MACHINE_EFFECTS["auction.claimed"],
            },
            "wallet.linked": {
              target: STATE_MACHINE_EFFECTS["wallet.linked"],
            },
            "nft.assigned": {
              target: STATE_MACHINE_EFFECTS["nft.assigned"],
            },
            "admin.NFTAssigned": {
              target: STATE_MACHINE_EFFECTS["admin.NFTAssigned"],
            },
            TRANSACT: {
              target: "transacting",
            },
            CLOSE: {
              target: "playing",
            },
          },
        },
        refundAuction: {
          on: {
            "bid.refunded": (GAME_EVENT_HANDLERS as any)["bid.refunded"],
            CLOSE: {
              target: "autosaving",
            },
          },
        },

        jinAirdrop: {
          on: {
            "specialEvent.taskCompleted": (GAME_EVENT_HANDLERS as any)[
              "specialEvent.taskCompleted"
            ],
            CLOSE: {
              target: "playing",
            },
          },
        },
        playing: {
          id: "playing",
          entry: "clearTransactionId",
          on: {
            ...EFFECT_EVENT_HANDLERS,
            ...PLAYING_GAME_EVENT_HANDLERS,
            ...PLACEMENT_EVENT_HANDLERS,
            UPDATE_USERNAME: {
              actions: assign(({ context, event }) => ({
                state: {
                  ...context.state,
                  username: event.username,
                },
              })),
            },
            LAYOUT_APPLIED: {
              actions: assign(({ event }) => ({
                state: (event as LayoutAppliedEvent).state,
              })),
            },
            SAVE: {
              target: "autosaving",
            },
            TRANSACT: {
              target: "transacting",
            },
            BUY_GEMS: {
              target: "buyingBlockBucks",
            },
            REVEAL: {
              target: "revealing",
            },
            RESET: {
              target: "refreshing",
            },
            DEPOSIT: {
              target: "depositing",
            },
            DEPOSIT_FLOWER_FROM_LINKED_WALLET: {
              target: "depositingFlowerFromLinkedWallet",
            },
            DEPOSIT_SFL_FROM_LINKED_WALLET: {
              target: "depositingSFLFromLinkedWallet",
            },
            REFRESH: {
              target: "loading",
            },
            DAILY_RESET: {
              target: "dailyReset",
            },
            LANDSCAPE: {
              target: "landscaping",
              // `location` is mandatory: it keys the draft to the surface being
              // edited. Without it the sandbox never engages (every edit goes
              // live and Cancel has nothing to revert). Do NOT default it to
              // "farm" - a HUD on another surface that forgot to pass it would
              // then commit the farm and drop its own edits. Every LANDSCAPE
              // sender passes the Hud's location (see LandscapeButton).
              actions: assign(({ context, event }) =>
                beginDraft(context.state, (event as LandscapeEvent).location),
              ),
            },
            RANDOMISE: {
              target: "randomising",
            },
            BUY_SFL: {
              target: "buyingSFL",
            },
            SELL_MARKET_RESOURCE: { target: "sellMarketResource" },
            UPDATE_GEMS: {
              actions: assign(({ context, event }) => ({
                state: {
                  ...context.state,
                  inventory: {
                    ...context.state.inventory,
                    Gem: (context.state.inventory["Gem"] ?? new Decimal(0)).add(
                      event.amount,
                    ),
                  },
                  ...(event.coins != null && event.coins > 0
                    ? {
                        coins: (context.state.coins ?? 0) + event.coins,
                      }
                    : {}),
                },
                purchases: [
                  ...context.purchases,
                  {
                    id: "Gem",
                    method: "XSOLLA",
                    purchasedAt: Date.now(),
                    usd: 1, // Placeholder
                  } as Purchase,
                ],
              })),
            },
            UPDATE: {
              actions: assign(({ event }) => ({
                state: event.state,
              })),
            },
            VISIT: {
              target: "loadLandToVisit",
            },
          },
        },
        buyingSFL: {
          entry: "setTransactionId",
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context, event } = input;
              await buySFL({
                farmId: Number(context.farmId),
                token: authContext.user.rawToken as string,
                transactionId: context.transactionId as string,
                matic: (event as BuySFLEvent).maticAmount,
                amountOutMin: (event as BuySFLEvent).amountOutMin,
              });
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: {
              target: "refreshing",
            },
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        autosaving: {
          entry: "setTransactionId",
          id: "autosaving",
          on: {
            ...GAME_EVENT_HANDLERS,
            SAVE: {
              actions: assign({
                saveQueued: ({ context }) => context.actions.length > 0,
              }),
            },
          },
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context, event } = input;
              const farmId = context.visitorId ?? context.farmId;
              const data = await saveGame(
                context,
                event,
                farmId,
                authContext.user.rawToken as string,
              );

              return data;
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: [
              {
                target: "autosaving",
                reenter: true,
                // If a SAVE was queued up, go back into saving
                guard: ({ context }) => context.saveQueued,
                actions: assign(({ context, event }) =>
                  handleSuccessfulSave(context, event.output),
                ),
              },
              {
                // The player keeps their local farm, which may not have the
                // event the popups below would show. The next save brings it.
                target: "playing",
                guard: ({ context, event }) =>
                  !context.visitorId &&
                  replayRecentActions(context, event.output).rejected,
                actions: assign(({ context, event }) =>
                  handleSuccessfulSave(context, event.output),
                ),
              },
              {
                target: "seasonChanged",
                guard: ({ context, event }) => {
                  return (
                    context.state.island.type !== "basic" &&
                    (context.state.island.upgradedAt ?? 0) <
                      event.output.farm.seasonStartedAt &&
                    event.output.farm.season.startedAt !==
                      getLastTemperateSeasonStartedAt()
                  );
                },
                actions: assign(({ context, event }) =>
                  handleSuccessfulSave(context, event.output),
                ),
              },
              {
                target: "calendarEvent",
                guard: ({ context, event }) => {
                  if (context.visitorState) return false;

                  const game = event.output.farm;

                  const activeEvent = getActiveCalendarEvent({
                    calendar: game.calendar,
                  });

                  if (!activeEvent) return false;

                  const isAcknowledged =
                    game.calendar[activeEvent].acknowledgedAt;

                  return !isAcknowledged;
                },
                actions: assign(({ context, event }) =>
                  handleSuccessfulSave(context, event.output),
                ),
              },
              {
                target: "weatherEvent",
                guard: ({ context, event }) =>
                  !context.visitorState &&
                  !!getUnacknowledgedWeather({
                    game: event.output.farm,
                    now: Date.now(),
                  }),
                actions: assign(({ context, event }) =>
                  handleSuccessfulSave(context, event.output),
                ),
              },
              {
                target: "visiting",
                guard: ({ context }) => !!context.visitorId,
                actions: assign(({ context, event }) =>
                  handleSuccessfulSave(context, event.output),
                ),
              },
              {
                target: "playing",
                actions: assign(({ context, event }) =>
                  handleSuccessfulSave(context, event.output),
                ),
              },
            ],
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        transacting: {
          entry: "setTransactionId",
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context, event } = input;
              // Autosave just in case
              if (context.actions.length > 0) {
                await autosave({
                  farmId: Number(context.farmId),
                  sessionId: context.sessionId as string,
                  actions: context.actions,
                  token: authContext.user.rawToken as string,
                  fingerprint: context.fingerprint as string,
                  deviceTrackerId: context.deviceTrackerId as string,
                  transactionId: context.transactionId as string,
                  state: context.state,
                });
              }

              const { transaction, request } = event as TransactEvent;

              const { gameState } = await TRANSACTION_SIGNATURES[transaction]({
                ...request,
                farmId: Number(context.farmId),
                token: authContext.user.rawToken as string,
                transactionId: context.transactionId as string,
              });

              return {
                // sessionId: sessionId,
                farm: gameState,
              };
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: {
              target: "playing",
              actions: [
                assign(({ event }) => replaceSavedFarm(event.output.farm)),
              ],
            },
            onError: [
              {
                target: "playing",
                guard: ({ event }) =>
                  (event.error as any).message === ERRORS.REJECTED_TRANSACTION,
                actions: assign(({ context }) =>
                  clearActionsWithoutSavedFarm(context),
                ),
              },
              {
                target: "error",
                guard: ({ event }) =>
                  (event.error as any)?.message ===
                  ERRORS.WITHDRAW_MARKETPLACE_COOLDOWN,
                actions: ["assignErrorMessage", "assignWithdrawCooldowns"],
              },
              {
                target: "error",
                actions: "assignErrorMessage",
              },
            ],
          },
        },
        buyingBlockBucks: {
          entry: "setTransactionId",
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context, event } = input;
              const transaction = await buyBlockBucks({
                farmId: Number(context.farmId),
                type: (event as BuyBlockBucksEvent).currency,
                amount: (event as BuyBlockBucksEvent).amount,
                token: authContext.user.rawToken as string,
                transactionId: context.transactionId as string,
              });

              const response = await buyBlockBucksMATIC(transaction);

              return {
                ...response,
                amount: transaction.amount,
              };
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: {
              target: "playing",
              actions: assign(({ context, event }) => ({
                state: {
                  ...context.state,
                  inventory: {
                    ...context.state.inventory,
                    Gem: (context.state.inventory["Gem"] ?? new Decimal(0)).add(
                      event.output.amount,
                    ),
                  },
                },
                purchases: [
                  ...context.purchases,
                  {
                    id: `${event.output.amount} Gem`,
                    method: "MATIC",
                    purchasedAt: Date.now(),
                    usd: 1, // Placeholder
                  } as Purchase,
                ],
              })),
            },
            onError: [
              {
                target: "playing",
                guard: ({ event }) =>
                  (event.error as any).message === ERRORS.REJECTED_TRANSACTION,
                actions: assign(() => ({
                  actions: [],
                })),
              },
              {
                target: "#error",
                actions: "assignErrorMessage",
              },
            ],
          },
        },

        // Similar to autosaving, but for events that are only processed server side
        revealing: {
          entry: "setTransactionId",
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context, event: e } = input;
              // Grab the server side event to fire
              const { event } = e as { event: any; type: "REVEAL" };

              if (context.actions.length > 0) {
                await autosave({
                  farmId: Number(context.farmId),
                  sessionId: context.sessionId as string,
                  actions: context.actions,
                  token: authContext.user.rawToken as string,
                  fingerprint: context.fingerprint as string,
                  deviceTrackerId: context.deviceTrackerId as string,
                  transactionId: context.transactionId as string,
                  state: context.state,
                });
              }

              const { farm, changeset } = await autosave({
                farmId: Number(context.farmId),
                sessionId: context.sessionId as string,
                actions: [event],
                token: authContext.user.rawToken as string,
                fingerprint: context.fingerprint as string,
                deviceTrackerId: context.deviceTrackerId as string,
                transactionId: context.transactionId as string,
                state: context.state,
              });

              return {
                event,
                farm,
                changeset,
              };
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: [
              {
                target: "beanRevealed",
                guard: ({ event }) =>
                  event.output.event.type === "bean.harvested",
                actions: assign(({ context, event }) => {
                  return {
                    // Keep the reveal animation's local collectible until Continue.
                    ...replaceSavedFarm({
                      ...event.output.farm,
                      collectibles: {
                        ...event.output.farm.collectibles,
                        "Magic Bean": context.state.collectibles["Magic Bean"],
                      },
                    }),
                    revealed: event.output.changeset,
                  };
                }),
              },
              {
                target: "genieRevealed",
                guard: ({ event }) =>
                  event.output.event.type === "genieLamp.rubbed",
                actions: assign(({ context, event }) => {
                  const lamps = context.state.collectibles["Genie Lamp"]?.map(
                    (lamp) => {
                      if (lamp.id === event.output.event.id) {
                        return {
                          ...lamp,
                          rubbedCount: (lamp.rubbedCount ?? 0) + 1,
                        };
                      }

                      return lamp;
                    },
                  );

                  return {
                    // Keep the reveal animation's local collectible until Continue.
                    ...replaceSavedFarm({
                      ...event.output.farm,
                      collectibles: {
                        ...event.output.farm.collectibles,
                        "Genie Lamp": lamps,
                      },
                    }),
                    revealed: event.output.changeset,
                  };
                }),
              },
              {
                target: "revealed",
                actions: assign(({ event }) => ({
                  ...replaceSavedFarm(event.output.farm),
                  revealed: event.output.changeset,
                })),
              },
            ],
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        revealed: {
          on: {
            CONTINUE: {
              target: "playing",
              actions: assign(() => ({
                revealed: undefined,
              })),
            },
          },
        },

        genieRevealed: {
          on: {
            CONTINUE: {
              target: "playing",
              actions: assign(({ context, event }) => {
                const shouldRemoveLamp = (lamp: PlacedLamp) =>
                  lamp.id === event.id && (lamp.rubbedCount ?? 0) >= 3;

                // Delete the Lamp from the collectibles after it's been rubbed 3 times
                const lamps = context.state.collectibles["Genie Lamp"];
                const newLamps = lamps?.filter(
                  (lamp) => !shouldRemoveLamp(lamp),
                );

                return {
                  state: {
                    ...context.state,
                    collectibles: {
                      ...context.state.collectibles,
                      "Genie Lamp": newLamps,
                    },
                  },
                  revealed: undefined,
                };
              }),
            },
          },
        },
        beanRevealed: {
          on: {
            CONTINUE: {
              target: "playing",
              actions: assign(({ context, event }) => {
                // Delete the Bean from the collectibles
                const beans = context.state.collectibles["Magic Bean"];
                const newBeans = beans?.filter(
                  (bean) => !(bean.id === event.id),
                );

                return {
                  state: {
                    ...context.state,
                    collectibles: {
                      ...context.state.collectibles,
                      "Magic Bean": newBeans,
                    },
                  },
                  revealed: undefined,
                };
              }),
            },
          },
        },
        sellMarketResource: {
          entry: "setTransactionId",
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context, event } = input;
              const { item, pricePerUnit } = event as SellMarketResourceEvent;

              if (context.actions.length > 0) {
                await autosave({
                  farmId: Number(context.farmId),
                  sessionId: context.sessionId as string,
                  actions: context.actions,
                  token: authContext.user.rawToken as string,
                  fingerprint: context.fingerprint as string,
                  deviceTrackerId: context.deviceTrackerId as string,
                  transactionId: context.transactionId as string,
                  state: context.state,
                });
              }

              const { farm, prices, error } = await sellMarketResourceRequest({
                farmId: Number(context.farmId),
                token: authContext.user.rawToken as string,
                soldAt: new Date().toISOString(),
                item,
                pricePerUnit,
              });

              if (!error) {
                mfTrack("marketplace_trade", {
                  item_id: item,
                  price_sfl: pricePerUnit,
                  side: "sell",
                });
              }

              return {
                farm,
                error,
                prices,
              };
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: [
              {
                target: "priceChanged",
                guard: ({ event }) => event.output.error === "PRICE_CHANGED",
              },
              {
                target: "playing",
                actions: [
                  assign(({ event }) => replaceSavedFarm(event.output.farm)),
                  ({ event }) => {
                    // Only a cache: failing to write it must not stop the game
                    try {
                      setCachedMarketPrices(event.output.prices);
                    } catch {
                      // Storage unavailable or full
                    }
                  },
                ],
              },
            ],
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        priceChanged: {
          on: {
            CONTINUE: "playing",
          },
        },
        depositingFlowerFromLinkedWallet: {
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { event } = input;
              if (!wallet.getConnection()) throw new Error("No account");

              const { amount, depositAddress, selectedNetwork } =
                event as DepositFlowerFromLinkedWalletEvent;

              await depositFlower({
                account: wallet.getConnection() as `0x${string}`,
                depositAddress,
                amount,
                selectedNetwork,
              });
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: {
              target: "playing",
              // Sent, not raised: `playing` is observed before the effect.
              actions: sendTo(
                ({ self }): AnyActorRef => self,
                (): BlockchainEvent => ({
                  type: "flower.depositStarted",
                  effect: {
                    type: "flower.depositStarted",
                    chainId: getChainId(config),
                  },
                  authToken: authContext.user.rawToken as string,
                }),
              ),
            },
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        depositingSFLFromLinkedWallet: {
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { event } = input;
              const address = wallet.getConnection();
              if (!address) throw new Error("No account");

              const { amount, depositAddress, selectedNetwork } =
                event as DepositSFLFromLinkedWalletEvent;

              await depositSFL({
                account: address,
                depositAddress,
                amount,
                selectedNetwork,
              });
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: {
              target: "playing",
              // Sent, not raised: `playing` is observed before the effect.
              actions: sendTo(
                ({ self }): AnyActorRef => self,
                (): BlockchainEvent => ({
                  type: "sfl.depositStarted",
                  effect: {
                    type: "sfl.depositStarted",
                    chainId: getChainId(config),
                  },
                  authToken: authContext.user.rawToken as string,
                }),
              ),
            },
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        depositing: {
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context, event } = input;
              const account = wallet.getConnection();
              if (!account) throw new Error("No account");

              const {
                itemAmounts,
                itemIds,
                petIds,
                wearableIds,
                wearableAmounts,
                budIds,
              } = event as DepositEvent;

              await depositToFarm({
                account,
                farmId: context.nftId as number,
                itemIds: itemIds,
                itemAmounts: itemAmounts,
                wearableAmounts,
                wearableIds,
                budIds,
                petIds,
              });
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: {
              target: "refreshing",
            },
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        refreshing: {
          entry: "setTransactionId",
          invoke: {
            src: fromPromise(async ({ input }: { input: InvokeInput }) => {
              const { context } = input;
              if (context.actions.length > 0) {
                await autosave({
                  farmId: Number(context.farmId),
                  sessionId: context.sessionId as string,
                  actions: context.actions,
                  token: authContext.user.rawToken as string,
                  fingerprint: context.fingerprint as string,
                  deviceTrackerId: context.deviceTrackerId as string,
                  transactionId: context.transactionId as string,
                  state: context.state,
                });
              }

              const { success, changeset } = await reset({
                farmId: context.farmId,
                token: authContext.user.rawToken as string,
                fingerprint: context.fingerprint as string,
                transactionId: context.transactionId as string,
              });

              return { success, changeset };
            }),
            input: ({ context, event }) => ({ context, event }),
            onDone: [
              {
                target: "loading",
                actions: assign({
                  revealed: ({ event }) => event.output.changeset,
                  actions: () => [],
                }),
              },
            ],
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        error: {
          id: "error",
          on: {
            CONTINUE: "playing",
            REFRESH: {
              target: "loading",
            },
          },
        },
        introduction: {
          on: {
            ACKNOWLEDGE: {
              target: "notifying",
            },
          },
        },

        welcome: {
          on: {
            "bonus.claimed": (GAME_EVENT_HANDLERS as any)["bonus.claimed"],
            ACKNOWLEDGE: {
              target: "notifying",
            },
          },
        },

        termsAndConditions: {
          on: {
            "tcs.acknowledged": (GAME_EVENT_HANDLERS as any)[
              "tcs.acknowledged"
            ],
            ACKNOWLEDGE: {
              target: "notifying",
            },
          },
        },

        competition: {
          on: {
            "competition.started": (GAME_EVENT_HANDLERS as any)[
              "competition.started"
            ],
            ACKNOWLEDGE: {
              target: "notifying",
            },
          },
        },

        linkWallet: {
          on: {
            ACKNOWLEDGE: {
              target: "notifying",
            },
          },
        },
        gems: {
          on: {
            ACKNOWLEDGE: {
              target: "notifying",
            },
            "garbage.sold": (GAME_EVENT_HANDLERS as any)["garbage.sold"],
          },
        },

        communityCoin: {
          on: {
            ACKNOWLEDGE: {
              target: "notifying",
            },
            "garbage.sold": (GAME_EVENT_HANDLERS as any)["garbage.sold"],
          },
        },

        referralRewards: {
          on: {
            ACKNOWLEDGE: {
              target: "notifying",
            },
            "referral.rewardsClaimed": (GAME_EVENT_HANDLERS as any)[
              "referral.rewardsClaimed"
            ],
          },
        },
        referrals: {
          on: {
            ACKNOWLEDGE: {
              target: "notifying",
            },
          },
        },

        dailyReward: {
          on: {
            CONTINUE: {
              target: "notifying",
            },
            "dailyReward.claimed": (GAME_EVENT_HANDLERS as any)[
              "dailyReward.claimed"
            ],
          },
        },

        swarming: {
          on: {
            REFRESH: {
              target: "loading",
            },
          },
        },
        captcha: {
          id: "captcha",
          on: {
            // Posts the `captcha.succeeded` effect - the response's game
            // state comes back with `captcha.required` cleared.
            "captcha.succeeded": {
              target: "solvingCaptcha",
            },
            // Offered by the lockout countdown screen so the player can look
            // around while they wait. `captcha.required` is still set, so
            // their next interaction lands straight back here.
            CLOSE: {
              target: "playing",
            },
          },
        },
        landscaping: {
          // Every way out drops the draft - Cancel, but also the captcha jump
          // and errors - so unsaved positions never linger on the farm. Exit
          // runs before the transition's own actions, so a successful Save
          // still ends on the server's farm (commitDraft assigns it after).
          exit: assign(({ context }) => discardDraft(context)),
          invoke: {
            id: "landscaping",
            src: landscapingMachine,
            input: ({ event: e }): InputFrom<typeof landscapingMachine> => {
              const event = e as LandscapeEvent;

              return {
                placeable: event.placeable,
                action: event.action,
                requirements: event.requirements,
                coordinates: { x: 0, y: 0 },
                collisionDetected: true,
                multiple: event.multiple,
                maximum: event.maximum,
                location: event.location,
                // Opened to place one thing (a purchase or a chest item)
                // rather than with the hammer: the HUD saves and leaves once
                // it's down.
                quickPlace: !!event.placeable,
              };
            },
            // The child finishing is the Cancel path: the draft is discarded
            // (see `exit`) and any pending live actions are flushed (a no-op
            // when none).
            onDone: {
              target: "autosaving",
            },
            onError: [
              {
                target: "playing",
                guard: ({ event }) =>
                  (event.error as any).message === ERRORS.REJECTED_TRANSACTION,
              },
              {
                target: "error",
                actions: "assignErrorMessage",
              },
            ],
          },
          on: {
            ...LANDSCAPING_EVENT_HANDLERS,
            LAYOUT_APPLIED: {
              // The Saved Layouts modal is disabled while the draft is dirty,
              // so a server-applied layout is the new base as well.
              actions: assign(({ event }) => ({
                state: (event as LayoutAppliedEvent).state,
                baseState: (event as LayoutAppliedEvent).state,
              })),
            },
            ARRANGEMENT_SAVED: [
              {
                // Switching interior floors: the floor the player left is
                // saved; stay in landscaping, keyed to the new floor.
                guard: ({ event }) =>
                  !!(event as ArrangementSavedEvent).nextLocation,
                actions: assign(({ event }) =>
                  commitDraft(
                    (event as ArrangementSavedEvent).state,
                    (event as ArrangementSavedEvent).nextLocation,
                  ),
                ),
              },
              {
                // A live action could have been queued between the flush and
                // the response; autosaving is a no-op when there are none.
                target: "autosaving",
                actions: assign(({ event }) =>
                  commitDraft((event as ArrangementSavedEvent).state),
                ),
              },
            ],
            SURFACE_CHANGED: {
              actions: assign(({ context, event }) =>
                rekeyDraft(
                  context.state,
                  (event as SurfaceChangedEvent).location,
                ),
              ),
            },
            ARRANGEMENT_REJECTED: {
              actions: assign(({ event }) => ({
                arrangementConflicts: (event as ArrangementRejectedEvent)
                  .conflicts,
              })),
            },
            SAVE: {
              actions: sendTo(
                "landscaping",
                ({ context }) =>
                  ({
                    type: "SAVE",
                    gameMachineContext: context,
                    rawToken: authContext.user.rawToken as string,
                    farmId: context.farmId,
                  }) as SaveEvent,
              ),
            },
            SAVE_SUCCESS: {
              // A mid-session flush of live actions: the server's farm is the
              // new base and the draft is replayed on top of it. A skipped
              // save (nothing queued, or ART_MODE) reports the draft itself
              // as the farm and must change nothing - see
              // settleLandscapingSave.
              actions: assign(({ context, event }) => {
                const save = (event as { data?: any }).data;

                if (save.skipped) return {};
                const saved = handleSuccessfulSave(context, save);
                return {
                  ...saved,
                  ...settleLandscapingSave(
                    context,
                    { state: saved.state as GameState },
                    context.farmId,
                  ),
                };
              }),
            },
            SAVE_ERROR: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
        randomising: {
          invoke: {
            src: fromPromise(async () => {
              const { game } = await generateTestLand();

              return { game };
            }),
            onDone: {
              target: "playing",
              actions: assign({
                state: ({ context, event }) => ({
                  ...context.state,
                  ...makeGame(event.output.game),
                }),
              }),
            },
            onError: {
              target: "error",
              actions: "assignErrorMessage",
            },
          },
        },
      },
      on: {
        PAUSE: {
          actions: assign({
            paused: () => true,
          }),
        },
        PLAY: {
          actions: assign({
            paused: () => false,
          }),
        },
        COMMUNITY_UPDATE: {
          actions: assign({
            state: ({ event }) => event.game,
          }),
        },
        // Same screen the autosave 409 shows, without waiting for an autosave.
        // Skipped while `loading`: a tab mid-REFRESH is about to announce a
        // fresh session and must not be bounced straight back to error by a
        // notice meant for the session it is leaving behind.
        SESSION_REPLACED: {
          target: "#error",
          guard: and([not(stateIn("loading")), not(stateIn("error"))]),
          actions: assign({
            errorCode: () => ERRORS.MULTIPLE_DEVICES_OPEN as ErrorCode,
          }),
        },
      },
    },
    {
      actions: {
        endVisit: assign(({ context }) => ({
          visitorId: undefined,
          visitorState: undefined,
          visitorNftId: undefined,
          hasHelpedPlayerToday: undefined,
          state: context.visitorState,
          farmId: context.visitorId,
          nftId: context.visitorNftId,
          socialDetails: context.visitorSocialDetails,
          visitorSocialDetails: undefined,
          actions: [],
        })),
        initialiseAnalytics: ({ context, event }) => {
          if (!ART_MODE) {
            const { analyticsId } = getEventOutput(event);

            // Identify first: any event emitted after this attaches to a
            // durable id rather than the SDK's anonymous one, which
            // regenerates per session and is what makes players look like
            // one-day visitors.
            mfIdentify(`account${analyticsId}`, {
              farmId: context.farmId,
            });
            mfSetUser(`account${analyticsId}`);

            gameAnalytics.initialise({
              id: analyticsId,
            });
            onboardingAnalytics.initialise({
              id: context.farmId,
            });
            onboardingAnalytics.logEvent("login");

            // `initialiseAnalytics` runs on every session load, including
            // REFRESH, so an unguarded call emits `login` once per session
            // rather than once per player. A tutorial funnel step with more
            // events than players makes the drop-off between steps
            // uninterpretable, so the milestone is marked per account and
            // emitted only the first time.
            //
            // The marker is written before the event is sent: a failed write
            // should suppress a duplicate, not license one.
            if (!hasCompletedLoginStep(context.farmId)) {
              markLoginStepCompleted(context.farmId);
              trackTutorialStep("login");
            }
          }
        },
        assignUrl: () => {
          if (window.location.hash.includes("retreat")) return;
          if (window.location.hash.includes("world")) return;

          // if (!ART_MODE) {
          //   window.history.replaceState(
          //     null,
          //     "",
          //     `${window.location.pathname}#/land/${context.farmId}`
          //   );
          // }
        },
        assignErrorMessage: assign(({ context, event }) => ({
          errorCode: getEventError(event).message,
          // Only `EffectError` carries `data`; everything else clears it so a
          // stale `availableAt` never leaks into an unrelated error screen.
          errorDetails: getEventError(event)?.data ?? undefined,
          ...clearActionsWithoutSavedFarm(context),
        })),
        assignWithdrawCooldowns: assign({
          withdrawCooldowns: ({ context, event }) => ({
            ...context.withdrawCooldowns,
            ...getWithdrawCooldownItems(getEventError(event)),
          }),
          blockedWithdrawal: ({ event }) =>
            getWithdrawCooldownItems(getEventError(event)),
        }),
        assignGame: assign({
          unconfirmedFlowerBeds: undefined,
          farmId: ({ event }) => getEventOutput(event).farmId,
          state: ({ event }) => getEventOutput(event).state,
          sessionId: ({ event }) => getEventOutput(event).sessionId,
          fingerprint: ({ event }) => getEventOutput(event).fingerprint,
          deviceTrackerId: ({ event }) => getEventOutput(event).deviceTrackerId,
          announcements: ({ event }) => getEventOutput(event).announcements,
          moderation: ({ event }) => getEventOutput(event).moderation,
          farmAddress: ({ event }) => getEventOutput(event).farmAddress,
          linkedWallet: ({ event }) => getEventOutput(event).linkedWallet,
          wallet: ({ event }) => getEventOutput(event).wallet,
          nftId: ({ event }) => getEventOutput(event).nftId,
          verified: ({ event }) => getEventOutput(event).verified,
          purchases: ({ event }) => getEventOutput(event).purchases,
          discordId: ({ event }) => getEventOutput(event).discordId,
          socialDetails: ({ event }) => getEventOutput(event).socialDetails,
          oauthNonce: ({ event }) => getEventOutput(event).oauthNonce,
          prices: ({ event }) => getEventOutput(event).prices,
          method: ({ event }) => getEventOutput(event).method,
          accountTradedAt: ({ event }) => getEventOutput(event).accountTradedAt,
          totalHelpedToday: ({ event }) =>
            getEventOutput(event).totalHelpedToday,
        }),
        setTransactionId: assign({
          transactionId: () => randomID(),
        }),
        clearTransactionId: assign({
          transactionId: () => undefined,
        }),
      },
    },
  );
}
