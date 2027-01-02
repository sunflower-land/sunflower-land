import React, { useContext, useEffect, useState } from "react";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Label } from "components/ui/Label";

import creditCard from "assets/icons/credit_card.png";
import whaleIcon from "assets/icons/whale.webp";
import usdcIcon from "assets/icons/usdc.svg";
import gemBundle01 from "assets/icons/gem_bundles/gem_bundle_01.webp";
import gemBundle02 from "assets/icons/gem_bundles/gem_bundle_02.webp";
import gemBundle03 from "assets/icons/gem_bundles/gem_bundle_03.webp";
import gemBundle04 from "assets/icons/gem_bundles/gem_bundle_04.webp";
import gemBundle05 from "assets/icons/gem_bundles/gem_bundle_05.webp";
import { Button } from "components/ui/Button";
import { ButtonPanel } from "components/ui/Panel";
import { NumberInput } from "components/ui/NumberInput";
import classNames from "classnames";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { Loading } from "features/auth/components";
import { SquareIcon } from "components/ui/SquareIcon";
import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import type { MachineState } from "features/game/lib/gameMachine";
import { ITEM_DETAILS } from "features/game/types/images";
import flowerIcon from "assets/icons/flower_token.webp";
import levelUpIcon from "assets/icons/level_up.png";
import Decimal from "decimal.js-light";
import { secondsToString } from "lib/utils/time";
import { getFlowerGemPriceMultiplier } from "features/game/lib/flowerGemDiscount";
import { useSound } from "lib/utils/hooks/useSound";

export const STARTER_PACK = "STARTER_PACK" as const;
export const STARTER_PACK_GEMS = 300;
export const STARTER_PACK_COINS = 500;
export const STARTER_PACK_USD = 0.49;

export interface Price {
  amount: number | typeof STARTER_PACK;
  usd: number;
  image?: string;
  img_width?: number;
  /** Kept as a pricing anchor for custom amounts, but hidden from the grid */
  hidden?: boolean;
}

const PRICES: Price[] = [
  { amount: 100, usd: 1.29, image: ITEM_DETAILS.Gem.image, img_width: 12 },
  { amount: 650, usd: 6.49, image: gemBundle01, img_width: 14 },
  { amount: 1350, usd: 12.99, image: gemBundle02, img_width: 16 },
  { amount: 2800, usd: 25.99, image: gemBundle03, img_width: 20 },
  { amount: 7400, usd: 64.99, image: gemBundle04, img_width: 21, hidden: true },
  { amount: 15500, usd: 129.99, image: gemBundle05, img_width: 27 },
  { amount: 200000, usd: 1299.99 },
];

/** Tiles shown in the grid (7,400 is hidden but still anchors custom pricing) */
const DISPLAYED_PRICES = PRICES.filter((price) => !price.hidden);

/** Numeric bundles used to anchor custom amounts, sorted ascending */
const ANCHOR_BUNDLES = PRICES.filter(
  (price): price is Price & { amount: number } =>
    typeof price.amount === "number",
).sort((a, b) => a.amount - b.amount);

export const CUSTOM_GEMS_MIN = 10;
export const CUSTOM_GEMS_MAX = ANCHOR_BUNDLES[ANCHOR_BUNDLES.length - 1].amount; // whale pack size (200,000)

/** Largest bundle whose amount is at or below `amount` (the pricing anchor). */
function getAnchorBundle(amount: number): Price & { amount: number } {
  return (
    [...ANCHOR_BUNDLES].reverse().find((bundle) => bundle.amount <= amount) ??
    ANCHOR_BUNDLES[0]
  );
}

/** Smallest bundle strictly larger than `amount`, or undefined if none. */
function getNextBundle(
  amount: number,
): (Price & { amount: number }) | undefined {
  return ANCHOR_BUNDLES.find((bundle) => bundle.amount > amount);
}

/**
 * Anchor a custom gem amount to the nearest bundle at or below it and return the
 * full (pre-discount) USD price, using that bundle's per-gem rate.
 */
export function getCustomGemsUSD(amount: number): number {
  const anchor = getAnchorBundle(amount);
  const usdPerGem = anchor.usd / anchor.amount;
  return amount * usdPerGem;
}

const STARTER_PACK_AVAILABLE_SECONDS = 7 * 24 * 60 * 60; // First 7 days
/** Exported for StarterOfferModal time remaining display */
export const starterOfferSecondsLeftSelector = (state: MachineState) => {
  const deadline =
    new Date(state.context.state.createdAt).getTime() +
    STARTER_PACK_AVAILABLE_SECONDS * 1000;
  return Math.max(0, (deadline - Date.now()) / 1000);
};
const _starterOfferSecondsLeft = starterOfferSecondsLeftSelector;

/** Show starter offer only when time hasn't expired and player hasn't purchased gems yet */
const _canShowStarterOffer = (state: MachineState) => {
  const timeLeft = _starterOfferSecondsLeft(state);
  const hasPurchasedXsollaOrMatic = state.context.purchases.length > 0;
  const hasPurchasedFlower =
    !!state.context.state.farmActivity["Gems Purchased"];
  return timeLeft > 0 && !hasPurchasedXsollaOrMatic && !hasPurchasedFlower;
};

interface Props {
  isSaving: boolean;
  price?: { usd: number; amount: number | typeof STARTER_PACK };
  hideIntroLabel?: boolean;
  setPrice: (price?: {
    usd: number;
    amount: number | typeof STARTER_PACK;
  }) => void;
  onFlowerBuy: (quote: number, bundle: number | typeof STARTER_PACK) => void;
  onCreditCardBuy: () => void;
  onHideBuyBBLabel: (hide: boolean) => void;
  onBack?: () => void;
}

export const BuyGems: React.FC<Props> = ({
  isSaving,
  price,
  setPrice,
  onFlowerBuy,
  onCreditCardBuy,
  onHideBuyBBLabel,
  onBack,
}) => {
  const { gameService } = useContext(Context);
  const button = useSound("button");
  const canShowStarterOffer = useSelector(gameService, _canShowStarterOffer);
  const starterOfferSecondsLeft = useSelector(
    gameService,
    _starterOfferSecondsLeft,
  );

  const [showFlowerConfirm, setShowFlowerConfirm] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [customAmount, setCustomAmount] = useState(0);
  const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);
  const [showCustomConfirm, setShowCustomConfirm] = useState(false);
  const { t } = useAppTranslation();

  useEffect(() => {
    if (showFlowerConfirm || showCustom) {
      onHideBuyBBLabel(true);
    } else {
      onHideBuyBBLabel(false);
    }
  }, [showFlowerConfirm, showCustom, onHideBuyBBLabel]);

  if (!!price && showFlowerConfirm) {
    const flowerPrice =
      gameService.getSnapshot().context.prices.sfl?.usd ?? 0.0;

    const flowerUSD = price.usd * getFlowerGemPriceMultiplier();

    // 4 Decimal places
    const flowerQuote = new Decimal(flowerUSD / flowerPrice).toFixed(4);

    const hasFlower = gameService
      .getSnapshot()
      .context.state.balance.gte(flowerQuote);

    const isStarterPack = price.amount === STARTER_PACK;
    const gemsLabel = isStarterPack
      ? STARTER_PACK_GEMS
      : typeof price.amount === "number"
        ? price.amount
        : 0;

    return (
      <>
        <div className="flex items-center justify-between flex-wrap">
          <div className="flex items-center mr-2">
            <div className="py-2">
              <img
                src={SUNNYSIDE.icons.arrow_left}
                className="h-6 w-6 ml-2 cursor-pointer"
                onClick={() => {
                  button.play();
                  setPrice(undefined);
                  setShowFlowerConfirm(false);
                }}
              />
            </div>
            <Label
              icon={ITEM_DETAILS.Gem.image}
              type="default"
              className="ml-2"
            >
              {`${t("transaction.buy.gems")}`}
            </Label>
          </div>
          <Label type="warning">{`1 FLOWER = $${flowerPrice.toFixed(4)}`}</Label>
        </div>
        <div className="p-1">
          <div className="flex justify-between mb-1">
            <p className="text-sm">{t("gems")}</p>
            <div className="flex items-center space-x-2">
              <span>{`${gemsLabel} x`}</span>
              <img src={ITEM_DETAILS.Gem.image} className="w-6" />
            </div>
          </div>
          {isStarterPack && (
            <div className="flex justify-between mb-1">
              <p className="text-sm">{t("coins")}</p>
              <div className="flex items-center space-x-2">
                <span>{`${STARTER_PACK_COINS} x`}</span>
                <img src={SUNNYSIDE.ui.coinsImg} className="w-6" alt="coins" />
              </div>
            </div>
          )}

          <div className="flex justify-between mb-1">
            <p className="text-sm">{t("usd")}</p>
            <div className="flex items-center space-x-2">
              <span className="line-through">{`$${price.usd}`}</span>
              <span>{`$${flowerUSD.toFixed(2)} x`}</span>
              <img src={usdcIcon} className="w-6" />
            </div>
          </div>

          <div
            className="flex justify-between my-2 pt-2"
            style={{ borderTop: "1px solid #ead4aa" }}
          >
            <p className="text-sm">{`FLOWER`}</p>
            <div className="flex items-center space-x-2">
              <span>
                {flowerQuote} {`x`}{" "}
              </span>
              <img src={flowerIcon} className="w-6" />
            </div>
          </div>
        </div>

        <Button
          disabled={!hasFlower}
          onClick={() => onFlowerBuy(Number(flowerQuote), price.amount)}
          className="relative mt-0"
        >
          {!hasFlower && (
            <Label type="danger" className="absolute -top-4 right-0">
              {t("error.insufficientFlower")}
            </Label>
          )}
          {t("confirm")}
        </Button>
      </>
    );
  }

  if (showCustom) {
    const flowerPrice =
      gameService.getSnapshot().context.prices.sfl?.usd ?? 0.0;

    const amount = Math.floor(customAmount);
    const inRange = amount >= CUSTOM_GEMS_MIN && amount <= CUSTOM_GEMS_MAX;

    // Anchor down to the nearest bundle and apply the FLOWER discount
    const usd = inRange ? getCustomGemsUSD(amount) : 0;
    const flowerUSD = usd * getFlowerGemPriceMultiplier();
    const usdPerGem = inRange ? flowerUSD / amount : 0;
    const flowerQuote =
      inRange && flowerPrice > 0
        ? new Decimal(flowerUSD / flowerPrice).toFixed(4)
        : "0.0000";

    const hasFlower = gameService
      .getSnapshot()
      .context.state.balance.gte(flowerQuote);

    const canConfirm = inRange && flowerPrice > 0 && hasFlower;

    // Nudge the player towards the next bundle. The FLOWER discount is a flat
    // multiplier, so we compare pre-discount USD (the inequality is identical).
    const anchorBundle = inRange ? getAnchorBundle(amount) : undefined;
    const nextBundle = inRange ? getNextBundle(amount) : undefined;
    // Buying the next bundle whole is strictly cheaper AND gives more gems.
    const isCheaperToBuyMore = !!nextBundle && usd > nextBundle.usd;
    // Otherwise, how much cheaper per-gem the next bundle is (soft upsell).
    const nextBundleDiscount =
      nextBundle && amount > 0
        ? Math.round(
            (1 - nextBundle.usd / nextBundle.amount / (usd / amount)) * 100,
          )
        : 0;
    // Only surface the discount upsell once they're in the top 20% of the
    // current tier (i.e. close to the next bundle).
    const isNearNextBundle =
      !!anchorBundle &&
      !!nextBundle &&
      nextBundle.amount > anchorBundle.amount &&
      (amount - anchorBundle.amount) /
        (nextBundle.amount - anchorBundle.amount) >=
        0.8;

    const resetCustom = () => {
      setShowCustom(false);
      setCustomAmount(0);
      setShowUpgradePrompt(false);
      setShowCustomConfirm(false);
    };

    // Final confirmation: review what they'll pay and receive before buying.
    if (showCustomConfirm) {
      return (
        <>
          <div className="flex items-center justify-between flex-wrap">
            <div className="flex items-center mr-2">
              <div className="py-2">
                <img
                  src={SUNNYSIDE.icons.arrow_left}
                  className="h-6 w-6 ml-2 cursor-pointer"
                  onClick={() => {
                    button.play();
                    setShowCustomConfirm(false);
                  }}
                />
              </div>
              <Label
                icon={ITEM_DETAILS.Gem.image}
                type="default"
                className="ml-2"
              >
                {t("transaction.buy.gems")}
              </Label>
            </div>
            <Label type="warning">{`1 FLOWER = $${flowerPrice.toFixed(4)}`}</Label>
          </div>

          <div className="p-1">
            <div className="flex justify-between mb-1">
              <p className="text-sm">{t("gems")}</p>
              <div className="flex items-center space-x-2">
                <span>{`${amount} x`}</span>
                <img src={ITEM_DETAILS.Gem.image} className="w-6" />
              </div>
            </div>

            <div className="flex justify-between mb-1">
              <p className="text-sm">{t("usd")}</p>
              <div className="flex items-center space-x-2">
                <span className="line-through">{`$${usd.toFixed(2)}`}</span>
                <span>{`$${flowerUSD.toFixed(2)} x`}</span>
                <img src={usdcIcon} className="w-6" />
              </div>
            </div>

            <div
              className="flex justify-between my-2 pt-2"
              style={{ borderTop: "1px solid #ead4aa" }}
            >
              <p className="text-sm">{`FLOWER`}</p>
              <div className="flex items-center space-x-2">
                <span>
                  {flowerQuote} {`x`}{" "}
                </span>
                <img src={flowerIcon} className="w-6" />
              </div>
            </div>
          </div>

          <div className="flex space-x-1">
            <Button onClick={() => setShowCustomConfirm(false)}>
              {t("back")}
            </Button>
            <Button
              disabled={!canConfirm}
              onClick={() => onFlowerBuy(Number(flowerQuote), amount)}
              className="relative"
            >
              {inRange && flowerPrice > 0 && !hasFlower && (
                <Label type="danger" className="absolute -top-4 right-0">
                  {t("error.insufficientFlower")}
                </Label>
              )}
              {t("confirm")}
            </Button>
          </div>
        </>
      );
    }

    // Intercept "Confirm" when buying the next pack whole is strictly cheaper —
    // prompt them to upgrade instead of paying more for fewer gems.
    if (showUpgradePrompt && nextBundle) {
      return (
        <>
          <div className="flex items-center mr-2">
            <div className="py-2">
              <img
                src={SUNNYSIDE.icons.arrow_left}
                className="h-6 w-6 ml-2 cursor-pointer"
                onClick={() => {
                  button.play();
                  setShowUpgradePrompt(false);
                }}
              />
            </div>
            <Label icon={levelUpIcon} type="vibrant" className="ml-2">
              {t("transaction.upgradePack")}
            </Label>
          </div>
          <div className="flex flex-col items-center p-2 text-center">
            <img src={ITEM_DETAILS.Gem.image} className="w-12 my-2" />
            <p className="text-sm mb-1">
              {t("transaction.upgradePrompt", { amount: nextBundle.amount })}
            </p>
          </div>
          <Button
            onClick={() => {
              setCustomAmount(nextBundle.amount);
              setShowUpgradePrompt(false);
            }}
          >
            {t("transaction.upgradePack")}
          </Button>
        </>
      );
    }

    return (
      <>
        <div className="flex items-center justify-between flex-wrap">
          <div className="flex items-center mr-2">
            <div className="py-2">
              <img
                src={SUNNYSIDE.icons.arrow_left}
                className="h-6 w-6 ml-2 cursor-pointer"
                onClick={() => {
                  button.play();
                  resetCustom();
                }}
              />
            </div>
            <Label
              icon={ITEM_DETAILS.Gem.image}
              type="default"
              className="ml-2"
            >
              {t("transaction.flowerPurchase")}
            </Label>
          </div>
          <Label type="warning">{`1 FLOWER = $${flowerPrice.toFixed(4)}`}</Label>
        </div>

        <div className="p-1">
          <p className="text-xs mb-1">
            {t("transaction.enterGemAmount", {
              min: CUSTOM_GEMS_MIN,
              max: CUSTOM_GEMS_MAX,
            })}
          </p>
          <NumberInput
            value={customAmount}
            maxDecimalPlaces={0}
            isOutOfRange={amount > 0 && !inRange}
            icon={ITEM_DETAILS.Gem.image}
            onValueChange={(value) => setCustomAmount(value.toNumber())}
          />

          <div className="flex justify-between mt-3 mb-1">
            <p className="text-sm">{t("gems")}</p>
            <div className="flex items-center space-x-2">
              <span>{`${amount} x`}</span>
              <img src={ITEM_DETAILS.Gem.image} className="w-6" />
            </div>
          </div>

          <div className="flex justify-between mb-1">
            <p className="text-sm">{t("transaction.pricePerGem")}</p>
            <div className="flex items-center space-x-2">
              <span>{`$${usdPerGem.toFixed(4)}`}</span>
              <img src={ITEM_DETAILS.Gem.image} className="w-6" />
            </div>
          </div>

          <div className="flex justify-between mb-1">
            <p className="text-sm">{t("usd")}</p>
            <div className="flex items-center space-x-2">
              <span className="line-through">{`$${usd.toFixed(2)}`}</span>
              <span>{`$${flowerUSD.toFixed(2)} x`}</span>
              <img src={usdcIcon} className="w-6" />
            </div>
          </div>

          <div
            className="flex justify-between my-2 pt-2"
            style={{ borderTop: "1px solid #ead4aa" }}
          >
            <p className="text-sm">{`FLOWER`}</p>
            <div className="flex items-center space-x-2">
              <span>
                {flowerQuote} {`x`}{" "}
              </span>
              <img src={flowerIcon} className="w-6" />
            </div>
          </div>

          {nextBundle &&
          !isCheaperToBuyMore &&
          nextBundleDiscount > 0 &&
          isNearNextBundle ? (
            // Next pack isn't cheaper overall, but has a better per-gem rate.
            <p className="text-xxs italic mt-2">
              {t("transaction.nextPackDiscount", {
                amount: nextBundle.amount,
                discount: nextBundleDiscount,
              })}
            </p>
          ) : (
            <p className="text-xxs italic mt-2">
              {t("transaction.bulkDiscount")}
            </p>
          )}
        </div>

        <Button
          disabled={!canConfirm}
          onClick={() => {
            // If the next pack is strictly cheaper, nudge them to upgrade first.
            if (nextBundle && isCheaperToBuyMore) {
              setShowUpgradePrompt(true);
            } else {
              setShowCustomConfirm(true);
            }
          }}
          className="relative mt-0"
        >
          {inRange && flowerPrice > 0 && !hasFlower && (
            <Label type="danger" className="absolute -top-4 right-0">
              {t("error.insufficientFlower")}
            </Label>
          )}
          {t("confirm")}
        </Button>
      </>
    );
  }

  if (isSaving) {
    return (
      <div className="flex justify-center">
        <Loading />
      </div>
    );
  }

  const isStarterPackPrice = price?.amount === STARTER_PACK;
  const isWhalePack =
    !isStarterPackPrice &&
    typeof price?.amount === "number" &&
    price?.amount === PRICES[PRICES.length - 1].amount;

  if (price) {
    return (
      <>
        <div className="px-1">
          <div className="flex justify-between items-center pt-2 px-1">
            <div className="flex items-center gap-2">
              <img
                src={SUNNYSIDE.icons.arrow_left}
                className="w-6 cursor-pointer"
                onClick={() => {
                  button.play();
                  setPrice(undefined);
                }}
              />

              <Label
                type="default"
                icon={ITEM_DETAILS.Gem.image}
                className="ml-1.5"
              >
                {t("transaction.buy.gems")}
              </Label>
            </div>
            <a
              href="https://docs.sunflower-land.com/web3-and-economy/tokenomics#team-revenue-and-sustainability"
              className="text-xxs underline"
              target="_blank"
              rel="noreferrer"
            >
              {t("read.more")}
            </a>
          </div>
          <div className="flex items-center sm:text-sm justify-between mt-2 mb-3">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center space-x-2">
                <span className="text-xs">
                  {t("item")}{" "}
                  {isStarterPackPrice
                    ? `${STARTER_PACK_GEMS} x`
                    : `${price.amount} x`}
                </span>
                <img src={ITEM_DETAILS.Gem.image} className="w-6" />
              </div>
              {isStarterPackPrice && (
                <div className="flex items-center space-x-2">
                  <span className="text-xs">
                    {t("item")} {`${STARTER_PACK_COINS} x`}
                  </span>
                  <img
                    src={SUNNYSIDE.ui.coinsImg}
                    className="w-6"
                    alt="coins"
                  />
                </div>
              )}
            </div>
            <span className="text-xs">{`${t("total")}: US$${price.usd}`}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 mb-3">
            {!isWhalePack && (
              <>
                <ButtonPanel
                  onClick={onCreditCardBuy}
                  className={classNames(
                    "flex relative flex-col flex-1 items-center p-2",
                    {
                      "opacity-60 cursor-not-allowed":
                        typeof price.amount === "number" && price.amount === 1,
                      "cursor-pointer":
                        price.amount === STARTER_PACK ||
                        (typeof price.amount === "number" && price.amount > 1),
                    },
                  )}
                >
                  <span className="mb-2 text-xs">{t("card.cash")}</span>
                  <div className="flex flex-col flex-1 justify-center items-center mb-6 w-full">
                    <img src={creditCard} className="w-1/5 sm:w-1/5" />
                  </div>

                  <Label
                    type="warning"
                    className="absolute -bottom-2 h-8"
                    style={{
                      left: `${PIXEL_SCALE * -3}px`,
                      right: `${PIXEL_SCALE * -3}px`,
                      width: `calc(100% + ${PIXEL_SCALE * 6}px)`,
                    }}
                  >
                    {t("transaction.payCash")}
                  </Label>
                </ButtonPanel>
              </>
            )}
            <ButtonPanel
              onClick={() => setShowFlowerConfirm(true)}
              className="flex relative flex-col flex-1 items-center p-2 cursor-pointer"
            >
              <span className="mb-2 text-xs">{"FLOWER"}</span>
              <div className="flex flex-col flex-1 justify-center items-center mb-6 w-full">
                <img src={flowerIcon} className="w-1/5 sm:w-1/5" />
              </div>
              <Label
                type="warning"
                className="absolute h-8 -bottom-2"
                style={{
                  left: `${PIXEL_SCALE * -3}px`,
                  right: `${PIXEL_SCALE * -3}px`,
                  width: `calc(100% + ${PIXEL_SCALE * 6}px)`,
                }}
              >
                {t("transaction.payFlower")}
              </Label>
            </ButtonPanel>
          </div>
          {isWhalePack ? (
            <p className="text-xxs italic mb-2">{t("transaction.whalePack")}</p>
          ) : (
            <p className="text-xxs italic mb-2">
              {t("transaction.excludeFees")}
            </p>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <div className="flex justify-between items-center pt-2 px-1">
        <div className="flex items-center gap-2">
          {onBack && (
            <img
              src={SUNNYSIDE.icons.arrow_left}
              className="w-6 cursor-pointer"
              onClick={() => {
                button.play();
                onBack();
              }}
            />
          )}
          <Label
            type="default"
            icon={ITEM_DETAILS.Gem.image}
            className="ml-1.5"
          >
            {t("transaction.buy.gems")}
          </Label>
        </div>
        <a
          href="https://docs.sunflower-land.com/web3-and-economy/tokenomics#team-revenue-and-sustainability"
          className="text-xxs underline"
          target="_blank"
          rel="noreferrer"
        >
          {t("read.more")}
        </a>
      </div>

      <div className="flex flex-col w-full p-1">
        {canShowStarterOffer && (
          <ButtonPanel
            onClick={() =>
              setPrice({ amount: STARTER_PACK, usd: STARTER_PACK_USD })
            }
            className="w-full mb-1"
          >
            <div className="flex justify-between items-center">
              <Label type="vibrant">{t("transaction.starterOffer")}</Label>
              <Label icon={SUNNYSIDE.icons.stopwatch} type="info">
                {t("vipExpiry.timeLeft", {
                  time: secondsToString(starterOfferSecondsLeft, {
                    length: "short",
                  }),
                })}
              </Label>
            </div>
            <div className="flex w-full">
              <div>
                <div className="flex items-center">
                  <SquareIcon icon={ITEM_DETAILS.Gem.image} width={10} />
                  <span className="ml-1 text-sm">{`${STARTER_PACK_GEMS} x Gems`}</span>
                </div>
                <div className="flex items-center mt-0.5">
                  <img
                    src={SUNNYSIDE.ui.coinsImg}
                    alt="coins"
                    className="w-5 h-5 object-contain"
                  />
                  <span className="ml-1 text-sm">{`${STARTER_PACK_COINS} x ${t("coins")}`}</span>
                </div>
              </div>
              <div className="flex flex-col justify-end flex-1 items-end">
                <span className="text-sm mb-0.5 line-through">{`$4.49`}</span>
                <Label type="warning">{`US$${STARTER_PACK_USD}`}</Label>
              </div>
            </div>
          </ButtonPanel>
        )}

        <div className="grid grid-cols-3 gap-1 gap-y-2  sm:text-sm sm:gap-2">
          {DISPLAYED_PRICES.map((price, index) => {
            // Compare price to base package (PRICES only has numeric amounts)
            const amount = typeof price.amount === "number" ? price.amount : 0;
            const gemsPerDollar =
              100 / (PRICES.find((p) => p.amount === 100)?.usd ?? 0);
            const expected = gemsPerDollar * price.usd;
            const bonus = 100 * (amount / expected - 1);

            return (
              <ButtonPanel
                key={JSON.stringify(price)}
                className="flex flex-col items-center relative cursor-pointer hover:bg-brown-300"
                onClick={() => setPrice(price)}
              >
                {!!bonus && (
                  <Label type="success" className="absolute -right-2 -top-4">
                    {`+${bonus.toFixed(0)}%`}
                  </Label>
                )}

                {index === DISPLAYED_PRICES.length - 1 && (
                  <img
                    src={whaleIcon}
                    className="h-6 absolute -left-4 -top-4"
                  />
                )}

                <span className="whitespace-nowrap mb-2 mt-0.5">{`${price.amount} x`}</span>
                <div className="flex flex-1 justify-center items-center mb-6 w-full">
                  <img
                    src={price.image ?? ITEM_DETAILS.Gem.image}
                    style={{
                      width: `${PIXEL_SCALE * (price.img_width ?? 12)}px`,
                    }}
                    className="w-2/5 sm:w-1/4"
                  />
                </div>
                <Label
                  type="warning"
                  iconWidth={11}
                  className="absolute h-7  -bottom-2"
                  style={{
                    left: `${PIXEL_SCALE * -3}px`,
                    right: `${PIXEL_SCALE * -3}px`,
                    width: `calc(100% + ${PIXEL_SCALE * 6}px)`,
                  }}
                >
                  {`US$${price.usd}`}
                </Label>
              </ButtonPanel>
            );
          })}
        </div>

        <ButtonPanel
          onClick={() => setShowCustom(true)}
          className="w-full mt-3 relative cursor-pointer hover:bg-brown-300 flex items-center justify-between"
        >
          <div className="flex items-center">
            <SquareIcon icon={ITEM_DETAILS.Gem.image} width={10} />
            <span className="ml-2 text-sm">
              {t("transaction.enterCustomAmount")}
            </span>
          </div>
          <Label type="warning" icon={flowerIcon}>
            {`FLOWER`}
          </Label>
        </ButtonPanel>
      </div>
    </>
  );
};
