import { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import useSWR from "swr";
import * as AuthProvider from "features/auth/lib/Provider";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { postEffect } from "features/game/actions/effect";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { CONFIG } from "lib/config";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { canSendGifts } from "features/game/types/playerGifts";
import { useNow } from "lib/utils/hooks/useNow";
import { useOnMachineTransition } from "lib/utils/hooks/useOnMachineTransition";
import { playActionSound } from "lib/utils/actionSounds";
import { randomID } from "lib/utils/random";
import { type GiftsData, getGifts, searchGifts } from "../actions/giftData";

/** The logged in player's own farm, also while visiting another one. */
const _myFarmId = (state: MachineState) =>
  state.context.visitorId ?? state.context.farmId;
/** Your own farm, also while visiting another one */
const _myGame = (state: MachineState) =>
  state.context.visitorState ?? state.context.state;
const _isVisiting = (state: MachineState) => !!state.context.visitorId;
const _token = (state: AuthMachineState) =>
  state.context.user.rawToken as string;

const ERROR_MESSAGES: Record<string, TranslationKeys> = {
  GIFT_NOT_MUTUAL: "gifts.error.notMutual",
  GIFT_ALREADY_SENT: "gifts.error.alreadySent",
  GIFT_NOT_AVAILABLE: "gifts.error.notAvailable",
};

/** Who you are, for reading and sending gifts. */
export function useGiftAccess() {
  const { gameService } = useContext(Context);
  const { authService } = useContext(AuthProvider.Context);
  const game = useSelector(gameService, _myGame);
  // Live, so the gift button goes when VIP runs out mid-session
  const now = useNow({ live: true, intervalMs: 60_000 });

  return {
    /**
     * Whether you can send gifts (a VIP perk). Everyone sees the gift UI and
     * is told VIP is required; anyone can be sent one, and claim it.
     */
    canSend: canSendGifts({ game, now }),
    farmId: useSelector(gameService, _myFarmId),
    /** A gift is claimed into your own farm, so not while visiting */
    isVisiting: useSelector(gameService, _isVisiting),
    token: useSelector(authService, _token),
  };
}

/**
 * Your gifts. They are records of their own rather than farm state, so they
 * are fetched. Sending one changes no farm and is posted directly; claiming
 * one changes yours, so it goes through the game machine.
 *
 * Loaded for everyone: a player who can't send gifts can still be sent one.
 */
export function useGifts() {
  const { gameService } = useContext(Context);
  const { canSend, farmId, isVisiting, token } = useGiftAccess();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<TranslationKeys>();

  const {
    data,
    error: loadError,
    mutate,
  } = useSWR(
    CONFIG.API_URL ? ["gifts", farmId, token] : null,
    ([, , token]) => getGifts(token),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
    },
  );

  const refresh = () => {
    mutate();
  };

  useOnMachineTransition(
    gameService,
    "claimingGift",
    "claimingGiftSuccess",
    refresh,
  );
  // e.g. already opened on another device: drop the stale card
  useOnMachineTransition(
    gameService,
    "claimingGift",
    "claimingGiftFailed",
    refresh,
  );

  /** @returns whether it went through */
  const send = async (recipientId: number): Promise<boolean> => {
    setPending(true);
    setError(undefined);

    try {
      const { data: updated } = await postEffect({
        effect: { type: "playerGift.sent", farmId: recipientId },
        transactionId: randomID(),
        token,
        farmId,
      });
      playActionSound("gift");

      await mutate(updated as GiftsData, { revalidate: false });

      return true;
    } catch (e) {
      playActionSound("refuse");
      setError(ERROR_MESSAGES[(e as Error).message] ?? "gifts.error");
      await mutate();

      return false;
    } finally {
      setPending(false);
    }
  };

  return {
    canSend,
    isVisiting,
    gifts: data,
    /** The gifts could not be loaded; `refresh` tries again */
    loadFailed: !!loadError && !data,
    refresh,
    send,
    /** Search all of your mutual followers, beyond the ones `gifts` lists */
    search: (search: string) => searchGifts(token, search),
    pending,
    error,
    clearError: () => setError(undefined),
  };
}
