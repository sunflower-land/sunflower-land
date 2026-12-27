import { useContext, useEffect, useRef, useState } from "react";

import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { ERRORS } from "lib/errors";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { playActionSound } from "lib/utils/actionSounds";

export type BoostResult = {
  tweetId: string;
  ok: boolean;
  message: TranslationKeys;
};

export type BoostClaim = {
  /** Starts a claim. Returns false when the game can't take one right now. */
  claim: (tweetId: string) => boolean;
  /** The post being claimed right now. */
  claiming?: string;
  /** Outcome of the last claim. */
  result?: BoostResult;
};

const ERROR_MESSAGES: Partial<Record<string, TranslationKeys>> = {
  [ERRORS.TWITTER_BOOST_REPOST_NOT_FOUND]: "community.official.error.notFound",
  [ERRORS.TWITTER_BOOST_ALREADY_BOOSTED]:
    "community.official.error.alreadyBoosted",
  [ERRORS.TWITTER_BOOST_NOT_BOOSTABLE]: "community.official.error.notBoostable",
  [ERRORS.TWITTER_BOOST_RELINK_REQUIRED]: "community.official.error.reconnect",
};

/**
 * Owns "Boost for Rewards" claims for the mailbox. Lives in `LetterBox`, which
 * stays mounted while the mailbox modal opens and closes, so a claim that
 * finishes after the Community tab has gone still releases the game machine.
 */
export function useBoostClaim(): BoostClaim {
  const { gameService } = useContext(Context);
  // Read only inside the machine subscription, never during render.
  const claimingRef = useRef<string | undefined>(undefined);
  const [claiming, setClaiming] = useState<string>();
  const [result, setResult] = useState<BoostResult>();

  useEffect(() => {
    const onSnapshot = (snapshot: MachineState) => {
      const succeeded = snapshot.matches("boostingTwitterSuccess");
      const failed = snapshot.matches("boostingTwitterFailed");
      if (!succeeded && !failed) return;

      const tweetId = claimingRef.current;
      claimingRef.current = undefined;
      setClaiming(undefined);

      if (tweetId) {
        playActionSound(succeeded ? "claim_reward" : "refuse");
        setResult(
          succeeded
            ? { tweetId, ok: true, message: "community.official.success" }
            : {
                tweetId,
                ok: false,
                message:
                  ERROR_MESSAGES[snapshot.context.errorCode ?? ""] ??
                  "community.official.error.generic",
              },
        );
      }

      // Always release the machine, even for a claim we lost track of.
      gameService.send({ type: "CONTINUE" });
    };

    // A claim can already have settled by the time this mounts.
    onSnapshot(gameService.getSnapshot());
    const subscription = gameService.subscribe(onSnapshot);

    return () => subscription.unsubscribe();
  }, [gameService]);

  const claim = (tweetId: string) => {
    const event = {
      type: "twitter.boosted" as const,
      effect: { type: "twitter.boosted" as const, tweetId },
    };

    // e.g. another claim is running, or the game is autosaving: the machine
    // would drop the event, so leave it to the caller to retry.
    if (claimingRef.current || !gameService.getSnapshot().can(event)) {
      return false;
    }

    claimingRef.current = tweetId;
    setClaiming(tweetId);
    setResult(undefined);
    gameService.send(event);
    return true;
  };

  return { claim, claiming, result };
}
