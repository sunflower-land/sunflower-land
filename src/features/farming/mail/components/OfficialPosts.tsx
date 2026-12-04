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

import { getOfficialTweets } from "features/game/actions/getOfficialTweets";
import { hasVipAccess } from "features/game/lib/vipAccess";
import { ITEM_DETAILS } from "features/game/types/images";
import type { OfficialTweet } from "features/game/types/social";
import type { MachineState } from "features/game/lib/gameMachine";
import type { BoostClaim } from "../lib/useBoostClaim";

import { SUNNYSIDE } from "assets/sunnyside";

const IMAGE_SIZE = 50;

/** Give X a moment to show the new repost before we check for it. */
const CLAIM_DELAY_MS = 2000;

const _state = (state: MachineState) => state.context.state;
const _boosting = (state: MachineState) => state.matches("boostingTwitter");

interface Props {
  /** Closes the mailbox and opens the X linking flow. */
  onLinkX: () => void;
  /** Claim tracking, owned by `LetterBox` so it outlives this tab. */
  boostClaim: BoostClaim;
}

/**
 * "Boost for Rewards": our latest X posts, shown at the top of the mailbox
 * Community tab. Boosting opens X's repost window; when the player comes back
 * the game asks the server to check the repost and pay the reward.
 */
export const OfficialPosts: React.FC<Props> = ({ onLinkX, boostClaim }) => {
  const { gameService } = useContext(Context);
  const { authState } = useAuth();
  const { t } = useAppTranslation();
  // Live, so the advertised reward switches when VIP expires.
  const now = useNow({ live: true, intervalMs: 10 * 1000 });

  const token = authState.context.user.rawToken as string;
  const state = useSelector(gameService, _state);
  const boosting = useSelector(gameService, _boosting);

  const [tweets, setTweets] = useState<OfficialTweet[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  /** The post whose repost window we opened and are waiting on. */
  const [pending, setPending] = useState<string>();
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
  const claim = (tweetId: string) => {
    if (boostClaim.claim(tweetId)) {
      setPending(undefined);
    }
  };

  // Claim as soon as the player comes back from X.
  useEffect(() => {
    if (!pending) return;

    let timeout: number | undefined;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => claim(pending), CLAIM_DELAY_MS);
    };

    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.clearTimeout(timeout);
    };
  }, [pending]);

  const boost = (tweet: OfficialTweet) => {
    window.open(
      `https://x.com/intent/retweet?tweet_id=${tweet.tweetId}`,
      "_blank",
      "noopener,noreferrer",
    );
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
        const isClaiming = boosting && claiming === tweet.tweetId;
        const tweetResult =
          result?.tweetId === tweet.tweetId ? result : undefined;
        const isPending = pending === tweet.tweetId;

        return (
          <InnerPanel key={tweet.tweetId} className="mb-1 p-1">
            <a
              href={tweet.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-start mb-1"
            >
              <div
                className="mr-2 flex-shrink-0 flex items-center justify-center overflow-hidden bg-brown-300"
                style={{ width: IMAGE_SIZE, height: IMAGE_SIZE }}
              >
                <img
                  src={tweet.image ?? SUNNYSIDE.icons.expression_chat}
                  className={
                    tweet.image ? "w-full h-full object-cover" : "w-2/3"
                  }
                />
              </div>
              <div className="flex-1 overflow-hidden">
                <NewsContent
                  content={tweet.text}
                  variant="preview"
                  nowMs={now}
                  className="mb-1"
                />
                <span className="text-xxs">
                  {getRelativeTime(tweet.postedAt, now)}
                </span>
              </div>
            </a>

            {tweetResult && (
              <Label
                type={tweetResult.ok ? "success" : "danger"}
                className="mb-1 whitespace-normal"
              >
                {t(tweetResult.message)}
              </Label>
            )}

            {isBoosted ? (
              <Label type="success" icon={SUNNYSIDE.icons.confirm}>
                {t("community.official.boosted")}
              </Label>
            ) : isClaiming ? (
              <Loading text={t("community.official.boosting")} />
            ) : !isLinked ? (
              <Button onClick={onLinkX}>{t("community.official.linkX")}</Button>
            ) : isPending || tweetResult ? (
              <div className="flex flex-col gap-1">
                {isPending && (
                  <p className="text-xxs px-1">
                    {t("community.official.waiting")}
                  </p>
                )}
                <div className="flex gap-1">
                  <Button onClick={() => boost(tweet)}>
                    {t("community.official.boost")}
                  </Button>
                  <Button onClick={() => claim(tweet.tweetId)}>
                    {t("community.official.claim")}
                  </Button>
                </div>
              </div>
            ) : (
              <Button onClick={() => boost(tweet)}>
                <div className="flex items-center justify-center gap-1">
                  <img src={rewardImage} className="h-5" />
                  {t("community.official.boost")}
                </div>
              </Button>
            )}
          </InnerPanel>
        );
      })}
    </div>
  );
};
