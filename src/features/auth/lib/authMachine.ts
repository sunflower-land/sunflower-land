import {
  setup,
  assign,
  fromPromise,
  type ActorRefFrom,
  type SnapshotFrom,
} from "xstate";
import { CONFIG } from "lib/config";
import { ERRORS, type ErrorCode, isSocialLinkError } from "lib/errors";

import {
  saveReferrerId,
  getReferrerId as getReferrerIdFromLS,
} from "../actions/createAccount";
import { login, type Token, decodeToken } from "../actions/login";
import { randomID } from "lib/utils/random";
import { onboardingAnalytics } from "lib/onboardingAnalytics";
import {
  trackTutorialStep,
  type TutorialAuthMethod,
} from "lib/moonforgeTutorial";
import { getToken, removeJWT, saveJWT } from "../actions/social";
import { signUp, type UTM } from "../actions/signup";
import {
  captureTouch,
  getAttributionPayload,
  getFirstTouch,
} from "lib/analytics/attribution";
import { hasAdConsent } from "lib/analytics/consent";
import {
  getVisitorId,
  markSignedIn,
  markSignedUp,
  trackVisit,
} from "lib/analytics/visitor";
import { analyticsEvents } from "lib/analyticsEvents";
import { META_EVENT_IDS, trackMetaEvent } from "lib/analytics/meta";
import { claimFarm } from "../actions/claimFarm";
import type { BumpkinParts } from "lib/utils/tokenUriBuilder";
import { removeMinigameJWTs } from "features/world/ui/community/actions/portal";

export const ART_MODE = !CONFIG.API_URL;

/**
 * Which branch out of the welcome screen the player took, remembered until
 * authentication actually succeeds.
 *
 * `tutorial_step_completed` must fire on completion, not intent. Pressing
 * SIGN_IN/SIGNUP only says the player tried; the wallet may never connect and
 * the account may never be created. The branch is therefore recorded here and
 * the event is emitted from `authorising.onDone`, where a token exists.
 *
 * Analytics-only, deliberately outside the machine's context so no game state
 * or transition behaviour changes.
 */
let pendingAuthMethod: TutorialAuthMethod | undefined;

/**
 * Emit the auth milestone once the chosen path has actually completed.
 *
 * The two paths complete at different points. A returning player signing in
 * with a wallet is done when `login` resolves. A new player signing up is not
 * - `login` resolving only means they are authorised; the account itself does
 * not exist until `signUp` resolves in the `creating` state. Emitting both at
 * `authorising.onDone` would count an account as created for every player who
 * authorised and then abandoned the farm-creation step.
 */
function trackAuthCompleted(method: TutorialAuthMethod) {
  if (pendingAuthMethod !== method) return;

  trackTutorialStep("auth", { method });
  pendingAuthMethod = undefined;
}

const trackWalletAuthCompleted = () => trackAuthCompleted("wallet");
const trackAccountAuthCompleted = () => trackAuthCompleted("account");

const getFarmIdFromUrl = () => {
  const paths = window.location.href.split("/visit/");
  const id = paths[paths.length - 1];
  return parseInt(id);
};

const getDiscordCode = () => {
  const code = new URLSearchParams(window.location.search).get("code");

  return code;
};

/**
 * Errors the API can put on the OAuth redirect for a signed-in player who
 * was *linking* a social account (Discord / X), as opposed to logging in.
 * Their error screens need the game context (settings, refresh), so they
 * are left in the URL for the game machine to pick up in `loading`.
 */
const isInGameOAuthError = (code: string) =>
  isSocialLinkError(code) ||
  code === ERRORS.DISCORD_USER_EXISTS ||
  code === ERRORS.DISCORD_NOT_ON_SERVER;

const getUrlErrorCode = (): ErrorCode | undefined => {
  const errorParam = new URLSearchParams(window.location.search).get("error");
  if (!errorParam) return undefined;
  if (isInGameOAuthError(errorParam)) return undefined;
  // hasOwn — `in` also matches inherited props like `toString`, which
  // would let any URL param masquerade as a valid error code.
  return Object.prototype.hasOwnProperty.call(ERRORS, errorParam)
    ? (errorParam as ErrorCode)
    : undefined;
};

const clearUrlErrorParam = () => {
  const url = new URL(window.location.href);
  url.searchParams.delete("error");
  window.history.pushState({}, "", url.toString());
};

const getReferrerID = () => {
  const code = new URLSearchParams(window.location.search).get("ref");

  return code;
};

/**
 * Legacy `utm` object for the signup request, now derived from the frozen
 * first touch (first touch wins; the old per-key localStorage approach kept
 * the most recent value). Falls back to the old keys for players who landed
 * before this change and sign up after it.
 */
const getUTMs = (): UTM => {
  const first = getFirstTouch();
  if (first) {
    return {
      source: first.utm_source,
      medium: first.utm_medium,
      campaign: first.utm_campaign,
      content: first.utm_content,
      term: first.utm_term,
    };
  }
  return {
    source: localStorage.getItem("utm_source") ?? undefined,
    medium: localStorage.getItem("utm_medium") ?? undefined,
    campaign: localStorage.getItem("utm_campaign") ?? undefined,
    content: localStorage.getItem("utm_content") ?? undefined,
    term: localStorage.getItem("utm_term") ?? undefined,
  };
};

const deleteFarmUrl = () =>
  window.history.pushState({}, "", window.location.pathname);

type Farm = {
  farmId: number;
  address: string;
  createdAt: number;
  blacklistStatus: "OK" | "VERIFY" | "PENDING" | "REJECTED" | "BANNED";
  verificationUrl?: string;
};

interface Authentication {
  token?: Token;
  rawToken?: string;
}

export interface Context {
  user: Authentication;
  errorCode?: ErrorCode;
  transactionId?: string;
  visitingFarmId?: number;
  showPWAInstallPrompt?: boolean;
}

type StartEvent = Farm & {
  type: "START_GAME";
};

type ReturnEvent = {
  type: "RETURN";
};

type PWAInstallPromptShown = {
  type: "PWA_INSTALL_PROMPT_SHOWN";
};

export type CreateFarmEvent = {
  type: "CREATE_FARM";
  donation?: number;
  captcha?: string;
  hasEnoughMatic?: boolean;
  equipment: BumpkinParts;
};

type LoadFarmEvent = {
  type: "LOAD_FARM";
};

type ConnectedWalletEvent = {
  type: "CONNECTED";
  address: string;
  signature: string;
};

/** An email + password login succeeded (see `components/EmailLogin.tsx`). */
type EmailAuthenticatedEvent = {
  type: "EMAIL_AUTHENTICATED";
  data: { token: string };
};

type ClaimFarmEvent = {
  type: "CLAIM";
  id: number;
};

export type BlockchainEvent =
  | StartEvent
  | ReturnEvent
  | CreateFarmEvent
  | LoadFarmEvent
  | ConnectedWalletEvent
  | EmailAuthenticatedEvent
  | PWAInstallPromptShown
  | {
      type: "REFRESH";
    }
  | {
      type: "LOGOUT";
    }
  | { type: "CONTINUE" }
  | { type: "SIGNUP" }
  | { type: "BACK" }
  | { type: "CONNECT_TO_DISCORD" }
  | { type: "CONFIRM" }
  | { type: "SKIP" }
  | { type: "VERIFIED"; data: { token: string; account?: unknown } }
  | ClaimFarmEvent
  | { type: "SIGN_IN" };

export type BlockchainState = {
  value:
    | "idle"
    | "welcome"
    | "signIn"
    | "signUp"
    | "authorising"
    | "visiting"
    | "verifying"
    | "unauthorised"
    | "authorised"
    | "connected"
    | "noAccount"
    | "walletInUse"
    | "creating"
    | "claiming";
  context: Context;
};

type InvokeInput = { context: Context; event: BlockchainEvent };

/**
 * The payload of the event that triggered an action: the result of an invoke
 * (`output`) or the `data` sent along with an event such as VERIFIED.
 */
const getEventData = (event: any) => event.output ?? event.data;

export const authMachine = setup({
  types: {} as {
    context: Context;
    events: BlockchainEvent;
  },
  actors: {
    login: fromPromise<{ token: string | null }, InvokeInput>(
      async ({ input }) => {
        const { context, event } = input;
        const { address, signature } = event as any as ConnectedWalletEvent;

        const { token } = await login({
          transactionId: context.transactionId as string,
          address,
          signature,
        });

        return { token };
      },
    ),
  },
  actions: {
    assignToken: assign({
      user: ({ context, event }) => ({
        ...context.user,
        token: decodeToken(getEventData(event).token),
        rawToken: getEventData(event).token,
      }),
    }),
    saveToken: ({ context, event }) => {
      // Clear browser token
      const hasParamsJWT = new URLSearchParams(window.location.search).get(
        "token",
      );
      if (hasParamsJWT) {
        window.history.pushState({}, "", window.location.pathname);
      }

      // Save primary JWT
      saveJWT(getEventData(event)?.token ?? context.user.rawToken);
    },
    assignWeb2Token: assign({
      user: ({ context }) => ({
        ...context.user,
        token: decodeToken(getToken() as string),
        rawToken: getToken() as string,
      }),
    }),
    assignErrorMessage: assign({
      errorCode: ({ event }) => (event as any).error.message,
    }),
    assignUrlErrorCode: assign({
      errorCode: () => getUrlErrorCode(),
    }),
    clearUrlError: clearUrlErrorParam,

    assignVisitingFarmIdFromUrl: assign({
      visitingFarmId: () => getFarmIdFromUrl(),
    }),
    refreshFarm: assign({
      visitingFarmId: undefined,
    }),
    clearSession: () => {
      analyticsEvents.reset();
      removeJWT();
      removeMinigameJWTs();
    },
    deleteFarmIdUrl: deleteFarmUrl,
    setTransactionId: assign({
      transactionId: () => randomID(),
    }),
    clearTransactionId: assign({
      transactionId: () => undefined,
    }),
    setShowPWAInstallPrompt: assign({
      showPWAInstallPrompt: () =>
        new URLSearchParams(window.location.search).get("pwaInstall") ===
        "true",
    }),
    unsetShowPWAInstallPrompt: assign({
      showPWAInstallPrompt: () => false,
    }),
  },
  guards: {
    isVisitingUrl: () => window.location.href.includes("visit"),
    hasDiscordCode: () => !!getDiscordCode(),
  },
}).createMachine({
  id: "authMachine",
  initial: ART_MODE ? "connected" : "idle",
  context: { user: {} },
  states: {
    idle: {
      id: "idle",
      entry: () => {
        const referrerId = getReferrerID();

        if (referrerId) {
          saveReferrerId(referrerId);
        }

        // Idempotent: first touch is never overwritten, so passing through
        // idle again (OAuth return, retry) is safe.
        captureTouch();
      },
      always: [
        {
          // OAuth callbacks (e.g. googleCallback) redirect here with
          // ?error=<CODE> when login is refused. Surface that as the
          // unauthorised state so ErrorMessage renders the right screen.
          target: "unauthorised",
          guard: () => !!getUrlErrorCode(),
          actions: ["assignUrlErrorCode", "clearUrlError"],
        },
        {
          target: "authorised",
          guard: () => !!getToken(),
          actions: ["assignWeb2Token", "saveToken", "setShowPWAInstallPrompt"],
        },
        {
          target: "welcome",
        },
      ],
      on: {
        SIGN_IN: {
          target: "signIn",
        },
      },
    },
    welcome: {
      on: {
        SIGN_IN: {
          target: "signIn",
          actions: () => {
            onboardingAnalytics.logEvent("connect_wallet");
            // Intent only - the completed event fires from
            // `authorising.onDone`, once a token actually exists.
            pendingAuthMethod = "wallet";
          },
        },
        SIGNUP: {
          target: "signUp",
          actions: () => {
            onboardingAnalytics.logEvent("create_account");
            pendingAuthMethod = "account";
          },
        },
      },
    },

    signIn: {
      id: "signIn",
      entry: () => trackVisit("login_opened"),
      on: {
        CONNECTED: {
          target: "authorising",
        },
        // The token is not verified yet: like a wallet's it goes through
        // `verifying` before it can create or load a farm.
        EMAIL_AUTHENTICATED: {
          target: "verifying",
          // A token exists, which completes the sign in branch just as
          // `authorising.onDone` does for a wallet. On the signup branch this
          // reports nothing: that one completes in `creating`.
          actions: ["assignToken", trackWalletAuthCompleted],
        },
        BACK: {
          target: "welcome",
        },
      },
    },
    signUp: {
      id: "signUp",
      entry: () => trackVisit("login_opened"),
      on: {
        CONNECTED: {
          target: "authorising",
        },
        // The token is not verified yet: like a wallet's it goes through
        // `verifying` before it can create or load a farm.
        EMAIL_AUTHENTICATED: {
          target: "verifying",
          // A token exists, which completes the sign in branch just as
          // `authorising.onDone` does for a wallet. On the signup branch this
          // reports nothing: that one completes in `creating`.
          actions: ["assignToken", trackWalletAuthCompleted],
        },
        BACK: {
          target: "welcome",
        },
      },
    },

    authorising: {
      entry: "setTransactionId",
      invoke: {
        src: "login",
        input: ({ context, event }) => ({ context, event }),
        onDone: [
          {
            target: "verifying",
            // `login` resolved, which completes the wallet path only. The
            // account path is not finished until `signUp` resolves in
            // `creating`, so it is emitted there instead.
            actions: ["assignToken", trackWalletAuthCompleted],
          },
        ],
        onError: {
          target: "unauthorised",
          actions: "assignErrorMessage",
        },
      },
    },
    verifying: {
      on: {
        VERIFIED: {
          target: "authorised",
          actions: ["assignToken", "saveToken"],
        },
      },
    },
    authorised: {
      always: [
        {
          target: "noAccount",
          guard: ({ context }) => !context.user.token?.farmId,
        },
        {
          target: "connected",
          actions: () => markSignedIn(),
        },
      ],
    },
    connected: {
      entry: "clearTransactionId",

      on: {
        RETURN: {
          target: "#idle",
          actions: ["refreshFarm", "deleteFarmIdUrl"],
        },
        REFRESH: {
          target: "#idle",
        },
        LOGOUT: {
          target: "#idle",
          actions: ["clearSession", "refreshFarm"],
        },
        PWA_INSTALL_PROMPT_SHOWN: {
          actions: "unsetShowPWAInstallPrompt",
        },
      },
    },
    unauthorised: {
      id: "unauthorised",
      on: {
        RETURN: {
          target: "idle",
        },
      },
    },
    visiting: {
      entry: ({ context }) => {
        window.location.href = `${window.location.pathname}#/visit/${context.visitingFarmId}`;
      },
      on: {
        RETURN: {
          target: "idle",
          actions: ["refreshFarm", "deleteFarmIdUrl"],
        },
      },
    },
    noAccount: {
      entry: () => trackVisit("authenticated"),
      on: {
        CREATE_FARM: {
          target: "creating",
        },
        CLAIM: {
          target: "claiming",
        },
        BACK: {
          target: "idle",
        },
      },
    },
    walletInUse: {
      on: {
        CLAIM: {
          target: "claiming",
        },
        BACK: {
          target: "idle",
        },
      },
    },
    creating: {
      entry: "setTransactionId",
      invoke: {
        src: fromPromise(async ({ input }: { input: InvokeInput }) => {
          const { context, event } = input;
          const createEvent = event as CreateFarmEvent;
          const { token, farm } = await signUp({
            token: context.user.rawToken as string,
            transactionId: context.transactionId as string,
            referrerId: getReferrerIdFromLS(),
            utm: getUTMs(),
            attribution: getAttributionPayload(hasAdConsent()),
            visitorId: getVisitorId(),
            equipment: createEvent.equipment,
          });

          // Mirror of the server's CompleteRegistration (Conversions API)
          // with the same event id, so Meta counts the signup once.
          if (farm?.id) {
            trackMetaEvent(
              "CompleteRegistration",
              META_EVENT_IDS.completeRegistration(farm.id),
            );
          }

          return { token };
        }),
        input: ({ context, event }) => ({ context, event }),
        onDone: [
          {
            target: "connected",
            // The account now genuinely exists - this is where the account
            // path's auth milestone completes.
            actions: [
              "assignToken",
              "saveToken",
              trackAccountAuthCompleted,
              () => markSignedUp(),
            ],
          },
        ],
        onError: [
          {
            target: "walletInUse",
            guard: ({ event }) =>
              (event.error as any).message === ERRORS.SIGN_UP_FARM_EXISTS_ERROR,
          },
          {
            target: "unauthorised",
            actions: "assignErrorMessage",
          },
        ],
      },
    },

    claiming: {
      entry: "setTransactionId",
      invoke: {
        src: fromPromise(async ({ input }: { input: InvokeInput }) => {
          const { context, event } = input;
          const { id } = event as ClaimFarmEvent;
          const { token } = await claimFarm({
            token: context.user.rawToken as string,
            transactionId: context.transactionId as string,
            farmId: id,
          });

          return {
            token,
          };
        }),
        input: ({ context, event }) => ({ context, event }),
        onDone: [
          {
            target: "connected",
            actions: ["assignToken", "saveToken", () => markSignedIn()],
          },
        ],
        onError: {
          target: "unauthorised",
          actions: "assignErrorMessage",
        },
      },
    },
  },
  on: {
    REFRESH: {
      target: ".idle",
      actions: "refreshFarm",
    },
  },
});

export type MachineInterpreter = ActorRefFrom<typeof authMachine>;

export type AuthMachineState = SnapshotFrom<typeof authMachine>;
