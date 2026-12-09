import React, { useContext, useEffect, useState } from "react";
import confetti from "canvas-confetti";

import { Button } from "components/ui/Button";
import { Panel } from "components/ui/Panel";
import { Context } from "features/game/GameProvider";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { SUNNYSIDE } from "assets/sunnyside";

import {
  YEAR_IN_REVIEW_YEAR,
  type YearInReviewStats,
} from "../actions/getYearInReview";
import { formatStat, STATS } from "../lib/stats";

/**
 * The last page of the Year in Review: every stat in one list, with buttons
 * to copy the post, share it on X, or head back to the farm.
 */
export const SharePage: React.FC<{
  stats: YearInReviewStats;
  onDone: () => void;
}> = ({ stats, onDone }) => {
  const { t } = useAppTranslation();
  const { showAnimations } = useContext(Context);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!showAnimations) return;

    // The CSS reduced-motion rule can't reach the confetti canvas
    confetti({
      particleCount: 200,
      spread: 120,
      disableForReducedMotion: true,
    });
  }, [showAnimations]);

  useEffect(() => {
    if (!copied) return;

    const timeout = setTimeout(() => setCopied(false), 2000);

    return () => clearTimeout(timeout);
  }, [copied]);

  const post = [
    t("yearInReview.tweet.title", { year: YEAR_IN_REVIEW_YEAR }),
    "",
    // Leave out the stats the player didn't touch this year
    ...STATS.filter((config) => stats[config.name] > 0).map((config) =>
      t(config.tweet, { amount: formatStat(config, stats[config.name]) }),
    ),
    "",
    t("yearInReview.tweet.signoff"),
  ].join("\n");

  const copy = async () => {
    await navigator.clipboard.writeText(post);
    setCopied(true);
  };

  const share = () => {
    window.open(
      `https://x.com/intent/tweet?text=${encodeURIComponent(
        post,
      )}&url=${encodeURIComponent("https://sunflower-land.com")}`,
      "_blank",
    );
  };

  return (
    <Panel>
      <div className="p-1">
        <p className="text-sm mb-2">{t("yearInReview.summary.title")}</p>
        {STATS.map((config, index) => (
          <div
            key={config.name}
            className="flex items-center gap-2 py-1 yir-rise"
            style={{ animationDelay: `${index * 0.12}s` }}
          >
            <img
              src={config.icon}
              className="object-contain"
              style={{
                imageRendering: "pixelated",
                width: `${PIXEL_SCALE * 9}px`,
                height: `${PIXEL_SCALE * 9}px`,
              }}
            />
            <span className="text-xs flex-1">{t(config.label)}</span>
            <span className="text-sm">
              {formatStat(config, stats[config.name])}
            </span>
          </div>
        ))}
      </div>
      <div className="flex gap-1 mt-2">
        <Button variant="secondary" onClick={copy}>
          {copied ? t("copied") : t("yearInReview.share.copy")}
        </Button>
        <Button onClick={share}>
          <div className="flex items-center justify-center gap-1">
            <img src={SUNNYSIDE.icons.x} className="h-4" />
            {t("yearInReview.share.button")}
          </div>
        </Button>
      </div>
      <Button variant="secondary" className="mt-1" onClick={onDone}>
        {t("yearInReview.done")}
      </Button>
    </Panel>
  );
};
