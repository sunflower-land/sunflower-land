import React, { useContext, useEffect, useState } from "react";
import confetti from "canvas-confetti";

import { Modal } from "components/ui/Modal";
import { Button } from "components/ui/Button";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { Label } from "components/ui/Label";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import { Loading } from "features/auth/components/Loading";
import { useAuth } from "features/auth/lib/Provider";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { formatNumber } from "lib/utils/formatNumber";
import { randomID } from "lib/utils/random";
import { SUNNYSIDE } from "assets/sunnyside";

import deliveryIcon from "assets/icons/delivery.webp";
import choresIcon from "assets/icons/chores.webp";
import tradeIcon from "assets/icons/trade.png";
import flowerIcon from "assets/icons/flower_token.webp";

import {
  getYearInReview,
  YEAR_IN_REVIEW_YEAR,
  type YearInReviewStats,
} from "../actions/getYearInReview";

type StatName = keyof Pick<
  YearInReviewStats,
  | "deliveries"
  | "choresCompleted"
  | "bountiesSold"
  | "marketplaceSales"
  | "marketplaceVolume"
  | "auctionsWon"
>;

type StatConfig = {
  name: StatName;
  icon: string;
  label: TranslationKeys;
  description: TranslationKeys;
  /** One line of the share tweet, takes `{{amount}}` */
  tweet: TranslationKeys;
  decimalPlaces: number;
};

const STATS: StatConfig[] = [
  {
    name: "deliveries",
    icon: deliveryIcon,
    label: "yearInReview.deliveries",
    description: "yearInReview.deliveries.description",
    tweet: "yearInReview.tweet.deliveries",
    decimalPlaces: 0,
  },
  {
    name: "choresCompleted",
    icon: choresIcon,
    label: "yearInReview.chores",
    description: "yearInReview.chores.description",
    tweet: "yearInReview.tweet.chores",
    decimalPlaces: 0,
  },
  {
    name: "bountiesSold",
    icon: SUNNYSIDE.building.bountyBoard,
    label: "yearInReview.bounties",
    description: "yearInReview.bounties.description",
    tweet: "yearInReview.tweet.bounties",
    decimalPlaces: 0,
  },
  {
    name: "marketplaceSales",
    icon: tradeIcon,
    label: "yearInReview.marketplaceSales",
    description: "yearInReview.marketplaceSales.description",
    tweet: "yearInReview.tweet.marketplaceSales",
    decimalPlaces: 0,
  },
  {
    name: "marketplaceVolume",
    icon: flowerIcon,
    label: "yearInReview.marketplaceVolume",
    description: "yearInReview.marketplaceVolume.description",
    tweet: "yearInReview.tweet.marketplaceVolume",
    decimalPlaces: 2,
  },
  {
    name: "auctionsWon",
    icon: SUNNYSIDE.icons.treasure,
    label: "yearInReview.auctions",
    description: "yearInReview.auctions.description",
    tweet: "yearInReview.tweet.auctions",
    decimalPlaces: 0,
  },
];

// Intro, one page per stat, then the share page
const SLIDE_COUNT = STATS.length + 2;

const COUNT_UP_MS = 1500;

interface Props {
  show: boolean;
  onClose: () => void;
}

// Stats are generated once for the year, so one request per session is enough
let statsRequest: Promise<YearInReviewStats> | undefined;

const loadStats = (token: string) => {
  statsRequest ??= getYearInReview({ token, transactionId: randomID() }).catch(
    (error) => {
      // Let the next open try again
      statsRequest = undefined;
      throw error;
    },
  );

  return statsRequest;
};

export const YearInReviewModal: React.FC<Props> = ({ show, onClose }) => (
  <Modal show={show} onHide={onClose}>
    {/* Mounted only while open, so it starts again from the first page */}
    {show && <YearInReviewContent onClose={onClose} />}
  </Modal>
);

const YearInReviewContent: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { t } = useAppTranslation();
  const { authState } = useAuth();
  const token = authState.context.user.rawToken as string;

  const [stats, setStats] = useState<YearInReviewStats>();
  const [hasError, setHasError] = useState(false);
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    let active = true;

    loadStats(token)
      .then((result) => active && setStats(result))
      .catch(() => active && setHasError(true));

    return () => {
      active = false;
    };
  }, [token]);

  const isIntro = slide === 0;
  const isShare = slide === SLIDE_COUNT - 1;
  const stat = !isIntro && !isShare ? STATS[slide - 1] : undefined;

  return (
    <CloseButtonPanel
      title={t("yearInReview.title", { year: YEAR_IN_REVIEW_YEAR })}
      onClose={onClose}
    >
      {hasError && (
        <div className="p-2 flex flex-col items-start gap-2">
          <Label type="danger">{t("error")}</Label>
          <p className="text-xs">{t("yearInReview.error")}</p>
        </div>
      )}

      {!hasError && !stats && <Loading />}

      {!hasError && stats && (
        <>
          {isIntro && <IntroPage />}
          {/* Keyed so each stat remounts and replays its reveal */}
          {stat && <StatPage key={stat.name} stat={stat} stats={stats} />}
          {isShare && <SharePage stats={stats} />}

          <p className="text-xxs text-center my-1">
            {t("yearInReview.progress", {
              current: slide + 1,
              total: SLIDE_COUNT,
            })}
          </p>

          <div className="flex gap-1">
            {!isIntro && (
              <Button variant="secondary" onClick={() => setSlide(slide - 1)}>
                {t("back")}
              </Button>
            )}
            {!isShare && (
              <Button onClick={() => setSlide(slide + 1)}>
                {isIntro ? t("yearInReview.start") : t("next")}
              </Button>
            )}
          </div>
        </>
      )}
    </CloseButtonPanel>
  );
};

const IntroPage: React.FC = () => {
  const { t } = useAppTranslation();

  return (
    <InnerPanel className="flex flex-col items-center text-center p-2 py-6 gap-3">
      <img
        src={SUNNYSIDE.icons.heart}
        className="animate-float"
        style={{ width: `${PIXEL_SCALE * 13}px` }}
      />
      <p className="text-sm">{t("yearInReview.intro.title")}</p>
      <p className="text-xs max-w-[280px]">
        {t("yearInReview.intro.description", { year: YEAR_IN_REVIEW_YEAR })}
      </p>
    </InnerPanel>
  );
};

/**
 * Counts from 0 up to `value`, easing out so it slows as it lands.
 * Shows the final value straight away when animations are off.
 */
const CountUp: React.FC<{
  value: number;
  decimalPlaces: number;
  animate: boolean;
}> = ({ value, decimalPlaces, animate }) => {
  const [progress, setProgress] = useState(animate ? 0 : 1);

  useEffect(() => {
    if (!animate) return;

    let frame: number;
    let start: number | undefined;

    const tick = (time: number) => {
      start ??= time;
      const elapsed = Math.min((time - start) / COUNT_UP_MS, 1);
      setProgress(elapsed);
      if (elapsed < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [animate]);

  const eased = 1 - Math.pow(1 - progress, 3);
  const current = progress >= 1 ? value : value * eased;

  return <>{formatNumber(current, { decimalPlaces })}</>;
};

const StatPage: React.FC<{ stat: StatConfig; stats: YearInReviewStats }> = ({
  stat,
  stats,
}) => {
  const { t } = useAppTranslation();
  const { showAnimations } = useContext(Context);
  const value = stats[stat.name];

  useEffect(() => {
    if (!showAnimations || value <= 0) return;

    // Burst as the count lands
    const timeout = setTimeout(() => {
      confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
    }, COUNT_UP_MS);

    return () => clearTimeout(timeout);
  }, [showAnimations, value]);

  return (
    <InnerPanel className="flex flex-col items-center text-center p-2 py-6 gap-2">
      <img
        src={stat.icon}
        className="object-contain animate-bump"
        style={{
          width: `${PIXEL_SCALE * 20}px`,
          height: `${PIXEL_SCALE * 20}px`,
        }}
      />
      <p className="text-lg">
        <CountUp
          value={value}
          decimalPlaces={stat.decimalPlaces}
          animate={showAnimations && value > 0}
        />
      </p>
      <Label type="default">{t(stat.label)}</Label>
      <p className="text-xs max-w-[280px]">{t(stat.description)}</p>
    </InnerPanel>
  );
};

const SharePage: React.FC<{ stats: YearInReviewStats }> = ({ stats }) => {
  const { t } = useAppTranslation();
  const { showAnimations } = useContext(Context);

  useEffect(() => {
    if (showAnimations) confetti({ particleCount: 200, spread: 120 });
  }, [showAnimations]);

  const format = (config: StatConfig) =>
    formatNumber(stats[config.name], { decimalPlaces: config.decimalPlaces });

  // Leave out the stats the player didn't touch this year
  const tweet = [
    t("yearInReview.tweet.title", { year: YEAR_IN_REVIEW_YEAR }),
    "",
    ...STATS.filter((config) => stats[config.name] > 0).map((config) =>
      t(config.tweet, { amount: format(config) }),
    ),
    "",
    t("yearInReview.tweet.footer"),
  ].join("\n");

  const share = () => {
    window.open(
      `https://x.com/intent/tweet?text=${encodeURIComponent(
        tweet,
      )}&url=${encodeURIComponent("https://sunflower-land.com")}`,
      "_blank",
    );
  };

  return (
    <>
      <InnerPanel className="p-2 mb-1">
        <p className="text-sm text-center mb-2">
          {t("yearInReview.summary.title")}
        </p>
        <div className="grid grid-cols-2 gap-1">
          {STATS.map((config) => (
            <OuterPanel
              key={config.name}
              className="flex flex-col items-center text-center p-1 py-2"
            >
              <img
                src={config.icon}
                className="object-contain mb-1"
                style={{
                  width: `${PIXEL_SCALE * 12}px`,
                  height: `${PIXEL_SCALE * 12}px`,
                }}
              />
              <p className="text-sm">{format(config)}</p>
              <p className="text-xxs">{t(config.label)}</p>
            </OuterPanel>
          ))}
        </div>
      </InnerPanel>

      <InnerPanel className="p-2 mb-1">
        <Label type="default" icon={SUNNYSIDE.icons.x} className="mb-1">
          {t("yearInReview.share.preview")}
        </Label>
        <p className="text-xs whitespace-pre-line break-words">{tweet}</p>
      </InnerPanel>

      <Button onClick={share}>
        <div className="flex items-center justify-center gap-1">
          <img src={SUNNYSIDE.icons.x} className="h-4" />
          {t("yearInReview.share.button")}
        </div>
      </Button>
    </>
  );
};
