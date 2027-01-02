import React, { useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import classNames from "classnames";

import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Panel } from "components/ui/Panel";
import { Loading } from "features/auth/components/Loading";
import { useAuth } from "features/auth/lib/Provider";
import { Context } from "features/game/GameProvider";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useSound } from "lib/utils/hooks/useSound";
import { SUNNYSIDE } from "assets/sunnyside";
import { ITEM_DETAILS } from "features/game/types/images";

import {
  YEAR_IN_REVIEW_YEAR,
  type YearInReviewStats,
} from "./actions/getYearInReview";
import { SharePage } from "./components/SharePage";
import {
  formatStat,
  getPlayedStats,
  loadYearInReview,
  type StatConfig,
  type StatName,
} from "./lib/stats";
import { useYearInReviewAccess } from "./lib/useYearInReviewAccess";
import { closeYearInReview, useYearInReviewOpen } from "./lib/yearInReviewOpen";
import "./yearInReview.css";

/**
 * Each stat's full-screen colour, from the existing palette. Kept in this
 * file because Tailwind only scans .tsx for class names.
 */
const BACKGROUNDS: Record<StatName, string> = {
  deliveries: "bg-blue-600",
  choresCompleted: "bg-green-background",
  bountiesSold: "bg-brown-600",
  marketplaceSales: "bg-blue-300",
  marketplaceVolume: "bg-red-background",
  auctionsWon: "bg-brown-400",
};

/** One cell of the background pattern, holding a heart and a sunflower */
const PATTERN_CELL = PIXEL_SCALE * 40;

/** Enough cells to cover a large desktop screen */
const PATTERN_COUNT = 250;

const PatternIcon: React.FC<{ src: string }> = ({ src }) => (
  <div className="flex items-center justify-center">
    <img
      src={src}
      className="object-contain"
      style={{
        imageRendering: "pixelated",
        width: `${PIXEL_SCALE * 9}px`,
        height: `${PIXEL_SCALE * 9}px`,
      }}
    />
  </div>
);

/**
 * Dark silhouettes of hearts and sunflowers repeating behind every page, so
 * the flat colour isn't so bright and plain.
 */
const BackgroundPattern: React.FC = () => (
  <>
    <div className="absolute inset-0 bg-black bg-opacity-25 pointer-events-none" />
    <div
      className="absolute inset-0 grid pointer-events-none"
      style={{
        // Columns stretch to share out the leftover width, so no gap on the right
        gridTemplateColumns: `repeat(auto-fill, minmax(${PATTERN_CELL}px, 1fr))`,
        gridAutoRows: `${PATTERN_CELL}px`,
        // Turns the sprites into flat black silhouettes
        filter: "brightness(0)",
        opacity: 0.12,
      }}
    >
      {new Array(PATTERN_COUNT).fill(null).map((_, index) => (
        // A heart top-left and a sunflower bottom-right, so the pattern
        // staggers the same way whatever the number of columns
        <div key={index} className="grid grid-cols-2 grid-rows-2">
          <PatternIcon src={SUNNYSIDE.icons.heart} />
          <div />
          <div />
          <PatternIcon src={ITEM_DETAILS.Sunflower.image} />
        </div>
      ))}
    </div>
  </>
);

/** How many copies of the stat's icon fall down its page */
const RAIN_COUNT = 16;

/** Shrinks long numbers so they still fit a phone screen. */
const bigTextStyle = (text: string, max: number): React.CSSProperties => ({
  fontSize: `${Math.min(max, Math.floor(640 / text.length))}px`,
  lineHeight: 1,
});

const TapHint: React.FC<{ text: string }> = ({ text }) => (
  <p className="absolute bottom-4 inset-x-0 text-center text-xs animate-pulsate pointer-events-none">
    {text}
  </p>
);

const IntroSlide: React.FC = () => {
  const { t } = useAppTranslation();

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center gap-3 p-4">
      <img
        src={SUNNYSIDE.icons.heart}
        className="animate-float"
        style={{
          imageRendering: "pixelated",
          width: `${PIXEL_SCALE * 16}px`,
        }}
      />
      <p
        className="yir-slam"
        style={bigTextStyle(`${YEAR_IN_REVIEW_YEAR}`, 128)}
      >
        {YEAR_IN_REVIEW_YEAR}
      </p>
      <p className="text-lg yir-rise" style={{ animationDelay: "0.5s" }}>
        {t("yearInReview.intro.title")}
      </p>
      <p
        className="text-xs yir-rise max-w-[280px]"
        style={{ animationDelay: "0.8s" }}
      >
        {t("yearInReview.intro.description", { year: YEAR_IN_REVIEW_YEAR })}
      </p>
      <TapHint text={t("yearInReview.start")} />
    </div>
  );
};

/** The number slams in, the screen shakes and the stat's icon rains down. */
const StatSlide: React.FC<{ config: StatConfig; value: number }> = ({
  config,
  value,
}) => {
  const { t } = useAppTranslation();
  const amount = formatStat(config, value);

  return (
    <>
      {new Array(RAIN_COUNT).fill(null).map((_, index) => (
        <img
          key={index}
          src={config.icon}
          className="yir-fall object-contain"
          style={{
            left: `${(index * 37) % 95}%`,
            height: `${PIXEL_SCALE * (10 + (index % 3) * 4)}px`,
            animationDelay: `${0.8 + index * 0.09}s`,
            animationDuration: `${1.6 + (index % 4) * 0.35}s`,
          }}
        />
      ))}
      <div
        className="absolute inset-0 flex flex-col items-center justify-center text-center gap-3 p-4 yir-shake"
        style={{ animationDelay: "0.85s" }}
      >
        <p
          className="yir-slam"
          style={{ ...bigTextStyle(amount, 128), animationDelay: "0.5s" }}
        >
          {amount}
        </p>
        <p className="text-lg yir-rise" style={{ animationDelay: "1s" }}>
          {t(config.label)}
        </p>
        <p
          className="text-sm yir-rise mt-4 max-w-[280px]"
          style={{ animationDelay: "1.6s" }}
        >
          {t(config.description)}
        </p>
      </div>
      <TapHint text={t("yearInReview.tap")} />
    </>
  );
};

/**
 * The full-screen Year in Review: an intro, one page per stat, then a share
 * page. Opened from the load prompt and the mailbox widget, on top of the
 * game so the farm stays mounted underneath.
 */
export const YearInReview: React.FC = () => {
  const isOpen = useYearInReviewOpen();
  const hasAccess = useYearInReviewAccess();

  if (!isOpen || !hasAccess) return null;

  // Portalled out of the game tree, whose scaled containers would otherwise
  // trap this "fixed" page inside the farm board
  return createPortal(<YearInReviewPage />, document.body);
};

const YearInReviewPage: React.FC = () => {
  const { t } = useAppTranslation();
  const { showAnimations } = useContext(Context);
  const { authState } = useAuth();
  const token = authState.context.user.rawToken as string;

  const [stats, setStats] = useState<YearInReviewStats>();
  const [hasError, setHasError] = useState(false);
  const [slide, setSlide] = useState(0);
  const pageSound = useSound("tab");
  const closeSound = useSound("close");

  useEffect(() => {
    let active = true;

    loadYearInReview(token)
      .then((result) => active && setStats(result))
      .catch(() => active && setHasError(true));

    return () => {
      active = false;
    };
  }, [token]);

  const leave = closeYearInReview;

  // Zero stats get no page of their own: nothing to celebrate there
  const playedStats = stats ? getPlayedStats(stats) : [];
  // Intro, one page per played stat, then the share page
  const slideCount = playedStats.length + 2;
  const isShare = slide === slideCount - 1;
  const stat = slide > 0 && !isShare ? playedStats[slide - 1] : undefined;

  // Tap to move on; the left edge goes back a page
  const onTap = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!stats || isShare) return;

    const isBack = event.clientX < event.currentTarget.clientWidth * 0.25;

    if (isBack && slide === 0) return;

    pageSound.play();
    setSlide(isBack ? slide - 1 : slide + 1);
  };

  return (
    <div
      className={classNames(
        "fixed inset-0 z-50 overflow-hidden select-none text-white",
        (stat && BACKGROUNDS[stat.name]) ??
          (isShare ? "bg-blue-300" : "bg-blue-600"),
        {
          "cursor-pointer": !!stats && !isShare,
          "yir-still": !showAnimations,
        },
      )}
      onClick={onTap}
    >
      <BackgroundPattern />

      {hasError && (
        <div className="absolute inset-0 flex items-center justify-center p-3">
          <div className="w-full max-w-md text-black">
            <Panel>
              <div className="p-1 flex flex-col items-start gap-2 mb-1">
                <Label type="danger">{t("error")}</Label>
                <p className="text-xs">{t("yearInReview.error")}</p>
              </div>
              <Button onClick={leave}>{t("back")}</Button>
            </Panel>
          </div>
        </div>
      )}

      {!hasError && !stats && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loading />
        </div>
      )}

      {!hasError && stats && (
        <>
          {/* Keyed so each page remounts and replays its reveal */}
          <div key={slide}>
            {slide === 0 && <IntroSlide />}
            {stat && <StatSlide config={stat} value={stats[stat.name]} />}
            {isShare && (
              <div className="absolute inset-0 overflow-y-auto flex cursor-default">
                <div className="m-auto w-full max-w-md p-3 pt-10 text-black">
                  <SharePage stats={stats} onDone={leave} />
                </div>
              </div>
            )}
          </div>

          <div className="absolute top-2 left-2 right-12 flex gap-1 pointer-events-none">
            {new Array(slideCount).fill(null).map((_, index) => (
              <div
                key={index}
                className={classNames(
                  "h-1 flex-1",
                  index <= slide ? "bg-white" : "bg-overlay-white",
                )}
              />
            ))}
          </div>
        </>
      )}

      <img
        src={SUNNYSIDE.icons.close}
        className="absolute top-2 right-2 cursor-pointer"
        style={{
          imageRendering: "pixelated",
          width: `${PIXEL_SCALE * 11}px`,
        }}
        onClick={(event) => {
          event.stopPropagation();
          closeSound.play();
          leave();
        }}
      />
    </div>
  );
};
