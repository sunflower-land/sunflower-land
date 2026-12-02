import { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import useSWR, { useSWRConfig } from "swr";
import * as AuthProvider from "features/auth/lib/Provider";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { postEffect } from "features/game/actions/effect";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { CONFIG } from "lib/config";
import { hasFeatureAccess } from "lib/flags";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { randomID } from "lib/utils/random";
import { type BuddiesData, getBuddies } from "../actions/buddyData";

/** The logged in player's own farm, also while visiting another one. */
const _myFarmId = (state: MachineState) =>
  state.context.visitorId ?? state.context.farmId;
const _hasAccess = (state: MachineState) =>
  hasFeatureAccess(
    state.context.visitorState ?? state.context.state,
    "BUDDIES",
  );
const _token = (state: AuthMachineState) =>
  state.context.user.rawToken as string;

const ERROR_MESSAGES: Record<string, TranslationKeys> = {
  BUDDY_NOT_AVAILABLE: "buddy.error.notAvailable",
  BUDDY_REQUEST_EXISTS: "buddy.error.requestExists",
  BUDDY_REQUEST_NOT_FOUND: "buddy.error.requestNotFound",
  BUDDY_SLOTS_FULL: "buddy.error.slotsFull",
  BUDDY_TOO_MANY_REQUESTS: "buddies.tooManyRequests",
};

export type BuddyEffect =
  | "buddy.requested"
  | "buddy.accepted"
  | "buddy.declined"
  | "buddy.removed";

/** Who you are, for reading and changing buddy and garden records. */
export function useBuddyAccess() {
  const { gameService } = useContext(Context);
  const { authService } = useContext(AuthProvider.Context);

  return {
    hasAccess: useSelector(gameService, _hasAccess),
    farmId: useSelector(gameService, _myFarmId),
    token: useSelector(authService, _token),
  };
}

/**
 * Your buddies. They are records of their own rather than farm state, so they
 * are fetched, and their effects are posted directly.
 */
export function useBuddies() {
  const { hasAccess, farmId, token } = useBuddyAccess();
  const { mutate: mutateAll } = useSWRConfig();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<TranslationKeys>();

  const {
    data,
    error: loadError,
    mutate,
  } = useSWR(
    hasAccess && CONFIG.API_URL ? ["buddies", farmId, token] : null,
    ([, , token]) => getBuddies(token),
  );

  /** @returns whether it went through */
  const post = async (type: BuddyEffect, buddyId: number): Promise<boolean> => {
    setPending(true);
    setError(undefined);

    try {
      const { data: updated } = await postEffect({
        effect: { type, farmId: buddyId },
        transactionId: randomID(),
        token,
        farmId,
      });

      await mutate(updated as BuddiesData, { revalidate: false });
      // Columns in both gardens follow the buddies
      await mutateAll(
        (key) => Array.isArray(key) && key[0] === "communityGarden",
      );

      return true;
    } catch (e) {
      setError(ERROR_MESSAGES[(e as Error).message] ?? "buddies.error");
      await mutate();

      return false;
    } finally {
      setPending(false);
    }
  };

  return {
    hasAccess,
    buddies: data,
    /** The buddies could not be loaded; `reload` tries again */
    loadFailed: !!loadError && !data,
    reload: () => mutate(),
    post,
    pending,
    error,
  };
}
