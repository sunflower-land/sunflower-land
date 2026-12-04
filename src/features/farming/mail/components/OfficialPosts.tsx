import React, { useContext, useEffect, useRef, useState } from "react";
import { useSelector } from "@xstate/react";

import { InnerPanel } from "components/ui/Panel";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Loading } from "features/auth/components";
import { NewsContent } from "./NewsContent";

import { Context } from "features/game/GameProvider";
import { useAuth } from "features/auth/lib/Provider";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { useNow } from "lib/utils/hooks/useNow";
import { getRelativeTime } from "lib/utils/time";
import { ERRORS } from "lib/errors";
import { hasFeatureAccess } from "lib/flags";

import { getOfficialTweets } from "features/game/actions/getOfficialTweets";
import { hasVipAccess } from "features/game/lib/vipAccess";
import { ITEM_DETAILS } from "features/game/types/images";
import type { OfficialTweet } from "features/game/types/social";
import type { MachineState } from "features/game/lib/gameMachine";

import { SUNNYSIDE } from "assets/sunnyside";

const IMAGE_SIZE = 50;

/** Give X a moment to show the new repost before we check for it. */
const CLAIM_DELAY_MS = 2000;

const _state = (state: MachineState) => state.context.state;
const _boosting = (state: MachineState) => state.matches("boostingTwitter");

const ERROR_MESSAGES: Partial<Record<string, TranslationKeys>> = {
  [ERRORS.TWITTER_BOOST_REPOST_NOT_FOUND]: "community.official.error.notFound",
  [ERRORS.TWITTER_BOOST_ALREADY_BOOSTED]:
    "community.official.error.alreadyBoosted",
  [ERRORS.TWITTER_BOOST_NOT_BOOSTABLE]: "community.official.error.notBoostable",
  [ERRORS.TWITTER_BOOST_RELINK_REQUIRED]: "community.official.error.relink",
};

type Result = { tweetId: string; ok: boolean; message: TranslationKeys };

interface Props {
  /** Closes the mailbox and opens the X linking flow. */
  onLinkX: () => void;
}

/**
 * "Boost for Rewards": our latest X posts, shown at the top of the mailbox
 * Community tab. Boosting opens X's repost window; when the player comes back
 * the game asks the server to check the repost and pay the reward.
 */
export const OfficialPosts: React.FC<Props> = ({ onLinkX }) => {
  const { gameService } = useContext(Context);
  const { authState } = useAuth();
  const { t } = useAppTranslation();
  const now = useNow();

  const token = authState.context.user.rawToken as string;
  const state = useSelector(gameService, _state);
  const boosting = useSelector(gameService, _boosting);

  const [tweets, setTweets] = useState<OfficialTweet[]>([]);
  const [loading, setLoading] = useState(true);
  /** The post whose repost window we opened and are waiting on. */
  const [pending, setPending] = useState<string>();
  /** The post being claimed right now. */
  const [claiming, setClaiming] = useState<string>();
  // Read in the machine subscription below, which has no render-time value.
  const claimingRef = useRef<string | undefined>(undefined);
  const [result, setResult] = useState<Result>();

  const enabled = hasFeatureAccess(state, "X_BOOST");
  const isLinked = !!state.twitter?.isAuthorised;
  const boosted = state.twitter?.boostedTweetIds ?? [];
  const reward = hasVipAccess({ game: state, now })
    ? "Silver Food Box"
    : "Bronze Food Box";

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
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [enabled, token]);

  const claim = (tweetId: string) => {
    claimingRef.current = tweetId;
    setClaiming(tweetId);
    setPending(undefined);
    setResult(undefined);
    gameService.send("twitter.boosted", {
      effect: { type: "twitter.boosted", tweetId },
    });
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

  // Turn the effect's outcome into a message on the post, then hand the
  // machine back.
  useEffect(() => {
    const subscription = gameService.subscribe((snapshot) => {
      const succeeded = snapshot.matches("boostingTwitterSuccess");
      const failed = snapshot.matches("boostingTwitterFailed");
      const tweetId = claimingRef.current;
      if (!tweetId || (!succeeded && !failed)) return;

      claimingRef.current = undefined;
      setClaiming(undefined);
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
      gameService.send("CONTINUE");
    });

    return () => subscription.unsubscribe();
  }, [gameService]);

  const boost = (tweet: OfficialTweet) => {
    window.open(
      `https://x.com/intent/retweet?tweet_id=${tweet.tweetId}`,
      "_blank",
      "noopener,noreferrer",
    );
    setResult(undefined);
    setPending(tweet.tweetId);
  };

  if (!enabled || (!loading && tweets.length === 0)) {
    return null;
  }

  return (
    <div className="mb-2">
      <div className="flex items-center justify-between p-1">
        <Label type="vibrant">{t("community.official.heading")}</Label>
        <Label type="transparent" icon={ITEM_DETAILS[reward].image}>
          {reward}
        </Label>
      </div>
      <p className="text-xs px-1 mb-2">{t("community.official.description")}</p>

      {loading && <Loading />}

      {tweets.map((tweet) => {
        const isBoosted = boosted.includes(tweet.tweetId);
        const isClaiming = boosting && claiming === tweet.tweetId;
        const tweetResult =
          result?.tweetId === tweet.tweetId ? result : undefined;

        return (
          <InnerPanel key={tweet.tweetId} className="mb-1 p-1">
            <a
              href={tweet.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-start mb-1"
            >
              <div
                className="mr-2 flex-shrink-0 flex items-center justify-center overflow-hidden rounded bg-brown-300"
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
            ) : pending === tweet.tweetId || tweetResult ? (
              <div className="flex flex-col gap-1">
                {pending === tweet.tweetId && (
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
                  <img src={ITEM_DETAILS[reward].image} className="h-5" />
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
