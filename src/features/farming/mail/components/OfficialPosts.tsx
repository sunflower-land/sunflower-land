import React, { useContext, useEffect, useState } from "react";
import { useSelector } from "@xstate/react";

import { InnerPanel } from "components/ui/Panel";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Loading } from "features/auth/components";
import { NewsContent } from "./NewsContent";

import { Context } from "features/game/GameProvider";
import { useAuth } from "features/auth/lib/Provider";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { getRelativeTime } from "lib/utils/time";
import { hasFeatureAccess } from "lib/flags";

import { twitterOAuth } from "features/auth/actions/oauth";
import { getOfficialTweets } from "features/game/actions/getOfficialTweets";
import { hasVipAccess } from "features/game/lib/vipAccess";
import { ITEM_DETAILS } from "features/game/types/images";
import type { OfficialTweet } from "features/game/types/social";
import type { MachineState } from "features/game/lib/gameMachine";
import type { BoostClaim } from "../lib/useBoostClaim";

import { SUNNYSIDE } from "assets/sunnyside";
import giftIcon from "assets/icons/gift.png";

const IMAGE_SIZE = 50;

/** Give X a moment to show the new repost before we check for it. */
const CLAIM_DELAY_MS = 2000;

/**
 * X can take a few seconds to show a new repost on the player's timeline, so
 * a "not found" is re-checked quietly before it is shown: about 10 seconds
 * in all, with the waiting panel up the whole time.
 */
const MAX_CHECKS = 4;
const RECHECK_DELAY_MS = 3000;

const _state = (state: MachineState) => state.context.state;
const _oauthNonce = (state: MachineState) => state.context.oauthNonce;
const _boosting = (state: MachineState) => state.matches("boostingTwitter");

interface Props {
  /** Claim tracking, owned by `LetterBox` so it outlives this tab. */
  boostClaim: BoostClaim;
}

/**
 * "Boost for Rewards": our latest X posts, shown at the top of the mailbox
 * Community tab. Boosting opens X's repost window; when the player comes back
 * the game asks the server to check the repost and pay the reward.
 */
export const OfficialPosts: React.FC<Props> = ({ boostClaim }) => {
  const { gameService } = useContext(Context);
  const { authState } = useAuth();
  const { t } = useAppTranslation();
  // Live, so the advertised reward switches when VIP expires.
  const now = useNow({ live: true, intervalMs: 10 * 1000 });

  const token = authState.context.user.rawToken as string;
  const state = useSelector(gameService, _state);
  const oauthNonce = useSelector(gameService, _oauthNonce);
  const boosting = useSelector(gameService, _boosting);

  const [tweets, setTweets] = useState<OfficialTweet[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  /** The post whose repost window we opened and are waiting on. */
  const [pending, setPending] = useState<string>();
  /** The post we are about to claim, now that the player is back from X. */
  const [checking, setChecking] = useState<string>();
  /** How many times the current post has been checked since the last boost. */
  const [checks, setChecks] = useState<{ tweetId: string; count: number }>();
  const { claiming, result } = boostClaim;

  const enabled = hasFeatureAccess(state, "X_BOOST");
  const isLinked = !!state.twitter?.isAuthorised;
  const boosted = state.twitter?.boostedTweetIds ?? [];
  const isVip = hasVipAccess({ game: state, now });
  const rewardImage =
    ITEM_DETAILS[isVip ? "Silver Food Box" : "Bronze Food Box"].image;
  const rewardLabel = t(
    isVip
      ? "community.official.reward.silver"
      : "community.official.reward.bronze",
  );

  useEffect(() => {
    if (!enabled || !token) return;

    let active = true;

    getOfficialTweets({ token })
      .then((data) => {
        if (!active) return;
        setTweets(data);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoadFailed(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [enabled, token]);

  // A claim the game can't take yet (another claim, an autosave) stays
  // pending so the player can try again.
  const claim = (tweetId: string, { recheck = false } = {}) => {
    setChecking(undefined);
    const sent = boostClaim.claim(tweetId);
    if (sent) {
      setPending(undefined);
    }

    // A re-check the game couldn't take (e.g. mid-autosave) still counts, so
    // the loop moves on instead of waiting forever.
    if (sent || recheck) {
      setChecks((previous) => ({
        tweetId,
        count:
          recheck && previous?.tweetId === tweetId ? previous.count + 1 : 1,
      }));
    }
  };

  // Claim as soon as the player comes back from X: the tab becoming visible
  // again, or the window getting focus back (X opened as a popup).
  useEffect(() => {
    if (!pending) return;

    let timeout: number | undefined;
    const onReturn = () => {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(timeout);
      // Show "checking" straight away, rather than after the delay.
      setChecking(pending);
      timeout = window.setTimeout(() => claim(pending), CLAIM_DELAY_MS);
    };

    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.clearTimeout(timeout);
    };
  }, [pending]);

  // X hasn't shown the repost yet: check again shortly, up to MAX_CHECKS.
  useEffect(() => {
    if (
      !checks ||
      result?.tweetId !== checks.tweetId ||
      result.message !== "community.official.error.notFound" ||
      checks.count >= MAX_CHECKS
    ) {
      return;
    }

    const timeout = window.setTimeout(
      () => claim(checks.tweetId, { recheck: true }),
      RECHECK_DELAY_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [result, checks]);

  const boost = (tweet: OfficialTweet) => {
    window.open(
      `https://x.com/intent/retweet?tweet_id=${tweet.tweetId}`,
      "_blank",
      "noopener,noreferrer",
    );
    setChecks(undefined);
    setPending(tweet.tweetId);
  };

  // A successful empty list hides the section; a failed load says so.
  if (!enabled || (!loading && !loadFailed && tweets.length === 0)) {
    return null;
  }

  return (
    <div className="mb-2">
      <div className="flex items-center justify-between p-1">
        <Label type="vibrant">{t("community.official.heading")}</Label>
        <Label type="transparent" icon={rewardImage}>
          {rewardLabel}
        </Label>
      </div>
      <p className="text-xs px-1 mb-2">{t("community.official.description")}</p>

      {loading && <Loading />}

      {loadFailed && (
        <Label type="danger" className="mb-1 whitespace-normal">
          {t("community.official.error.load")}
        </Label>
      )}

      {tweets.map((tweet) => {
        const isBoosted = boosted.includes(tweet.tweetId);
        const isChecking =
          checking === tweet.tweetId ||
          (boosting && claiming === tweet.tweetId);
        const isPending = pending === tweet.tweetId;
        const lastResult =
          result?.tweetId === tweet.tweetId && !result.ok ? result : undefined;
        // A "not found" with checks left is still waiting, not an error.
        const isRechecking =
          lastResult?.message === "community.official.error.notFound" &&
          checks?.tweetId === tweet.tweetId &&
          checks.count < MAX_CHECKS;
        const isWaiting =
          !isBoosted && (isPending || isChecking || isRechecking);
        // Success needs no message: the row switches to "Boosted".
        const error = isRechecking ? undefined : lastResult;

        const thumbnail = (
          <div
            className="mr-2 flex-shrink-0 flex items-center justify-center overflow-hidden bg-brown-300"
            style={{ width: IMAGE_SIZE, height: IMAGE_SIZE }}
          >
            <img
              src={tweet.image ?? SUNNYSIDE.icons.expression_chat}
              className={tweet.image ? "w-full h-full object-cover" : "w-2/3"}
            />
          </div>
        );

        const content = (
          <NewsContent
            content={tweet.text}
            variant="preview"
            nowMs={now}
            className="mb-1"
          />
        );

        const status = (
          <span className="text-xxs">
            {getRelativeTime(tweet.postedAt, now)}
          </span>
        );

        const gift = <img src={giftIcon} className="h-4" />;
        const needsReconnect =
          error?.message === "community.official.error.reconnect";

        const action = isBoosted ? (
          <img
            src={SUNNYSIDE.icons.confirm}
            alt={t("community.official.boosted")}
            className="h-5 mx-2"
          />
        ) : !isLinked || needsReconnect ? (
          <Button
            className="w-auto"
            onClick={() => twitterOAuth({ nonce: oauthNonce })}
          >
            {t(
              needsReconnect
                ? "community.official.reconnectX"
                : "community.official.linkX.cta",
            )}
          </Button>
        ) : isWaiting ? null : error ? (
          <Button
            className="w-auto"
            aria-label={t("claim")}
            disabled={isChecking}
            onClick={() => claim(tweet.tweetId)}
          >
            {gift}
          </Button>
        ) : (
          <Button
            className="w-auto"
            aria-label={t("community.official.boost.cta")}
            onClick={() => boost(tweet)}
          >
            {gift}
          </Button>
        );

        // Shown from the moment the player heads to X until the check ends.
        const waitingPanel = isWaiting && (
          <div className="mt-1 p-1 flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Loading dotsOnly />
              <p className="text-xs">
                {isPending
                  ? t("community.official.waiting.title")
                  : t("community.official.boosting")}
              </p>
            </div>
            <Label type="warning" className="whitespace-normal">
              {t("community.official.waiting.dontClose")}
            </Label>
            {isPending && (
              <>
                <p className="text-xxs">{t("community.official.waiting")}</p>
                <Button onClick={() => claim(tweet.tweetId)}>
                  {t("community.official.waiting.reposted")}
                </Button>
              </>
            )}
          </div>
        );

        const errorLabel = !isBoosted && !isWaiting && error && (
          <Label type="danger" className="mt-1 whitespace-normal">
            {t(error.message)}
          </Label>
        );

        return (
          <InnerPanel key={tweet.tweetId} className="mb-1 p-1">
            <div className="flex items-center gap-1">
              <a
                href={tweet.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-start flex-1 min-w-0"
              >
                {thumbnail}
                <div className="flex-1 overflow-hidden">
                  {content}
                  {status}
                </div>
              </a>
              {action && <div className="flex-shrink-0">{action}</div>}
            </div>
            {waitingPanel}
            {errorLabel}
          </InnerPanel>
        );
      })}
    </div>
  );
};
