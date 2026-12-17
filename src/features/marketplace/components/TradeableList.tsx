import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import { Box } from "components/ui/Box";
import { Label } from "components/ui/Label";
import { Context } from "features/game/GameProvider";
import {
  getResourceTax,
  MARKETPLACE_TAX,
} from "features/game/types/marketplace";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

import tradeIcon from "assets/icons/trade.png";
import sflIcon from "assets/icons/flower_token.webp";
import lockIcon from "assets/icons/lock.png";

import type { TradeableDisplay } from "../lib/tradeables";
import { Button } from "components/ui/Button";
import { NumberInput } from "components/ui/NumberInput";
import { GameWallet } from "features/wallet/Wallet";
import { formatNumber } from "lib/utils/formatNumber";
import type { InventoryItemName } from "features/game/types/game";
import { TradeableSummary } from "./TradeableSummary";
import { getTradeType } from "../lib/getTradeType";
import { ResourceList } from "./ResourceList";
import Decimal from "decimal.js-light";

import {
  isTradeResource,
  type TradeResource,
} from "features/game/actions/tradeLimits";
import { ITEM_DETAILS } from "features/game/types/images";
import { calculateTradePoints } from "features/game/events/landExpansion/addTradePoints";
import {
  isAccountTradedWithin90Days,
  selectGameState,
  type MachineState,
} from "features/game/lib/gameMachine";
import { getDayOfYear } from "lib/utils/time";
import {
  hasReputation as checkPlayerReputation,
  Reputation,
} from "features/game/lib/reputation";
import { RequiredReputation } from "features/island/hud/components/reputation/Reputation";
import { SUNNYSIDE } from "assets/sunnyside";
import { FaceRecognition } from "features/retreat/components/personhood/FaceRecognition";
import { isFaceVerified } from "features/retreat/components/personhood/lib/faceRecognition";
import { useNow } from "lib/utils/hooks/useNow";
import { MAX_RESOURCE_LISTINGS } from "../lib/tradeLimits";
import {
  Locked,
  useIsLocked,
} from "features/retreat/components/personhood/Locked";
import { playActionSound } from "lib/utils/actionSounds";

const _gameMachineState = (state: MachineState) => state;

type TradeableListItemProps = {
  authToken: string;
  display: TradeableDisplay;
  id: number;
  count: number;
  floorPrice: number;
  highestOffer: number;
  onClose: () => void;
  economy?: string;
};

export const TradeableListItem: React.FC<TradeableListItemProps> = ({
  authToken,
  display,
  id,
  count,
  floorPrice,
  highestOffer,
  onClose,
  economy,
}) => {
  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);
  const { t } = useAppTranslation();

  const [showConfirmation, setShowConfirmation] = useState(false);
  const [showItemInUseWarning, setShowItemInUseWarning] = useState(false);
  const [price, setPrice] = useState(0);
  const [quantity, setQuantity] = useState(
    display.type === "economies" ? 1 : 0,
  );
  /** Number of identical listings to create (1–20). Only for resources */
  const [multiple, setMultiple] = useState(1);

  const game = useSelector(gameService, selectGameState);
  const now = useNow();
  const hasTradeReputation = checkPlayerReputation({
    game,
    reputation: Reputation.Cropkeeper,
    now,
  });
  // A hold stops the account trading; say so instead of a form that fails.
  const locked = useIsLocked();
  const accountTradedRecently = useSelector(gameService, (s) =>
    isAccountTradedWithin90Days(s.context),
  );

  const { state } = gameState.context;

  const getDailyListings = () => {
    const today = getDayOfYear(new Date());
    const dailyListings = gameState.context.state.trades.dailyListings ?? {
      date: 0,
      count: 0,
    };

    return dailyListings.date === today ? dailyListings.count : 0;
  };

  const dailyListings = getDailyListings();

  const tradeType = getTradeType({
    collection: display.type,
    id,
  });

  const isResource =
    isTradeResource(display.name as InventoryItemName) &&
    display.type === "collectibles";

  const isEconomyToken = display.type === "economies";
  const ECONOMY_MAX_QUANTITY = 1000;

  const hasReputationOrDailyQuota = hasTradeReputation || dailyListings < 1;

  const getAvailable = () => {
    // Subtract the listed amount
    const totalListed = Object.values(state.trades.listings ?? {}).reduce(
      (acc, listing) => {
        return acc + (listing.items[display.name] ?? 0);
      },
      0,
    );

    return count - totalListed;
  };

  // For resources: bulk listing stops at 20 listings per resource; past that,
  // listings can still be made one at a time.
  const currentListingCount = isResource
    ? Object.values(state.trades.listings ?? {}).filter(
        (listing) => (listing.items[display.name] ?? 0) > 0,
      ).length
    : 0;
  const maxMultiple =
    currentListingCount >= MAX_RESOURCE_LISTINGS
      ? 1
      : Math.min(
          MAX_RESOURCE_LISTINGS,
          MAX_RESOURCE_LISTINGS - currentListingCount,
        );

  // Otherwise show the list item UI
  const submitListing = () => {
    if (available === 0) {
      setShowItemInUseWarning(true);
      return;
    }

    setShowConfirmation(true);
  };

  const confirm = async ({ signature }: { signature?: string }) => {
    if (accountTradedRecently) return;
    gameService.send({
      type: "marketplace.listed",
      effect: {
        type: "marketplace.listed",
        itemId: id,
        collection: display.type,
        sfl: price,
        signature,
        quantity: Math.max(1, quantity),
        multiple,
        ...(display.type === "economies" && economy ? { economy } : {}),
      },
      authToken,
    });
    const sub = gameService.subscribe((state) => {
      if (state.matches("marketplaceListing")) return;
      sub.unsubscribe();
      if (state.matches("marketplaceListingSuccess"))
        playActionSound("confirm");
    });

    onClose();
  };

  const available = getAvailable();

  const canSubmitListing =
    !!price &&
    !accountTradedRecently &&
    !(isEconomyToken && (quantity < 1 || quantity > available));
  // Enter in a price/quantity field lists, the same as pressing List.
  const listOnEnter = () => {
    if (canSubmitListing) submitListing();
  };

  if (showItemInUseWarning) {
    return (
      <div className="flex flex-col">
        <Label type="danger" className="my-1 ml-2" icon={lockIcon}>
          {t("marketplace.itemInUse")}
        </Label>
        <div className="p-2 mb-1">{t("marketplace.itemInUseWarning")}</div>
        <Button onClick={onClose}>{t("close")}</Button>
      </div>
    );
  }

  const estTradePoints =
    price === 0
      ? 0
      : calculateTradePoints({
          sfl: price,
          points: 1,
        }).multipliedPoints;

  const isLessThanOffer = price <= highestOffer && !isResource;

  if (
    showConfirmation &&
    isResource &&
    !isFaceVerified({ game: gameState.context.state })
  ) {
    return <FaceRecognition />;
  }

  const needsLinkedWallet =
    tradeType === "onchain" && !gameService.getSnapshot().context.linkedWallet;

  if (showConfirmation) {
    if (needsLinkedWallet) {
      return (
        <GameWallet action="marketplace">
          <div className="p-2">
            <Label type="danger" className="-ml-1 mb-2">
              {t("are.you.sure")}
            </Label>
            {isLessThanOffer && (
              <Label type="danger" icon={lockIcon} className="my-1 mr-0.5">
                {t("marketplace.higherThanOffer", { price: highestOffer })}
              </Label>
            )}
            <p className="text-xs mb-2">{t("marketplace.confirmDetails")}</p>
            <TradeableSummary
              display={display}
              sfl={price}
              tax={new Decimal(price).mul(MARKETPLACE_TAX)}
              quantity={Math.max(1, quantity)}
              estTradePoints={estTradePoints}
              multiple={multiple}
            />
            <div className="flex items-start mt-2">
              <img src={SUNNYSIDE.icons.search} className="h-6 mr-2" />
              <p className="text-xs mb-2">{t("marketplace.dodgyTrades")}</p>
            </div>
          </div>

          <div className="flex">
            <Button onClick={() => setShowConfirmation(false)} className="mr-1">
              {t("cancel")}
            </Button>
            <Button
              disabled={isLessThanOffer || accountTradedRecently}
              onClick={() => confirm({})}
            >
              {t("confirm")}
            </Button>
          </div>
        </GameWallet>
      );
    }

    let tax = new Decimal(price).mul(MARKETPLACE_TAX);
    if (isResource) {
      tax = getResourceTax({ game: state, now }).mul(price);
    }

    return (
      <>
        <div className="p-2">
          <Label type="danger" className="-ml-1 mb-2">
            {t("are.you.sure")}
          </Label>
          {isLessThanOffer && (
            <Label type="danger" icon={lockIcon} className="my-1 mr-0.5">
              {t("marketplace.higherThanOffer", { price: highestOffer })}
            </Label>
          )}
          <p className="text-xs mb-2">{t("marketplace.confirmDetails")}</p>
          <TradeableSummary
            display={display}
            sfl={price}
            tax={tax}
            multiple={multiple}
            quantity={Math.max(1, quantity)}
            estTradePoints={estTradePoints}
          />
          <div className="flex items-start mt-2">
            <img src={SUNNYSIDE.icons.search} className="h-6 mr-2" />
            <p className="text-xs mb-2">{t("marketplace.dodgyTrades")}</p>
          </div>
        </div>

        <div className="flex">
          <Button onClick={() => setShowConfirmation(false)} className="mr-1">
            {t("cancel")}
          </Button>
          <Button
            disabled={isLessThanOffer || accountTradedRecently}
            onClick={() => confirm({})}
          >
            {t("confirm")}
          </Button>
        </div>
      </>
    );
  }

  if (isResource) {
    return (
      <ResourceList
        inventoryCount={new Decimal(available)}
        itemName={display.name as TradeResource}
        floorPrice={floorPrice}
        isSaving={false}
        onCancel={onClose}
        onList={submitListing}
        price={price}
        quantity={quantity}
        setPrice={setPrice}
        setQuantity={setQuantity}
        multiple={multiple}
        setMultiple={setMultiple}
        maxMultiple={maxMultiple}
      />
    );
  }

  if (locked) return <Locked />;

  const usd = gameService.getSnapshot().context.prices.sfl?.usd ?? 0.0;

  return (
    <div className="flex flex-col">
      <div className="flex justify-between flex-wrap">
        <Label type="default" className="my-1 ml-2" icon={tradeIcon}>
          {t("marketplace.listItem", {
            type: `${display.type.slice(0, display.type.length - 1)}`,
          })}
        </Label>

        {!hasReputationOrDailyQuota && (
          <RequiredReputation reputation={Reputation.Cropkeeper} />
        )}
      </div>
      <div className="flex justify-between">
        <div className="flex items-center">
          <Box image={display.image} disabled />
          <span className="text-sm">{display.name}</span>
        </div>
        <div className="flex items-center mr-1">
          <Label type={available < 1 ? "danger" : "default"}>
            {t("marketplace.availableCount", { count: available })}
          </Label>
        </div>
      </div>
      {available < 1 ? (
        <>
          <div className="p-2">{t("marketplace.youDontOwn")}</div>
          <Button onClick={onClose}>{t("close")}</Button>
        </>
      ) : (
        <>
          <div className="flex flex-col p-2">
            {isEconomyToken && (
              <>
                <Label type="default" className="mb-1">
                  {t("marketplace.quantity")}
                </Label>
                <div className="my-2 -mx-2">
                  <NumberInput
                    value={quantity}
                    onValueChange={(decimal) =>
                      setQuantity(
                        Math.min(
                          ECONOMY_MAX_QUANTITY,
                          Math.max(1, Math.floor(decimal.toNumber())),
                        ),
                      )
                    }
                    maxDecimalPlaces={0}
                    isOutOfRange={quantity > available || quantity < 1}
                    autoFocus
                    onEnter={listOnEnter}
                  />
                </div>
              </>
            )}
            <Label type="default" icon={sflIcon}>
              {t("bumpkinTrade.price")}
            </Label>
            <div className="my-2 -mx-2">
              <NumberInput
                value={price}
                onValueChange={(decimal) => setPrice(decimal.toNumber())}
                maxDecimalPlaces={tradeType === "onchain" ? 0 : 4}
                icon={sflIcon}
                // Economy tokens start on the quantity field above.
                autoFocus={!isEconomyToken}
                step={tradeType === "onchain" ? undefined : 0.0001}
                onEnter={listOnEnter}
              />
              <p className="text-xxs ml-2">
                {`$${new Decimal(usd).mul(price).toFixed(2)}`}
              </p>
            </div>
            <div
              className="flex justify-between"
              style={{
                borderBottom: "1px solid #ead4aa",
                padding: "5px 5px 5px 2px",
              }}
            >
              <span className="text-xs"> {t("bumpkinTrade.listingPrice")}</span>
              <p className="text-xs font-secondary">{`${formatNumber(price, {
                decimalPlaces: 4,
                showTrailingZeros: true,
              })} FLOWER`}</p>
            </div>
            <div
              className="flex justify-between"
              style={{
                borderBottom: "1px solid #ead4aa",
                padding: "5px 5px 5px 2px",
              }}
            >
              <span className="text-xs"> {t("bumpkinTrade.tradingFee")}</span>
              <p className="text-xs font-secondary">{`${formatNumber(
                price * MARKETPLACE_TAX,
                {
                  decimalPlaces: 4,
                  showTrailingZeros: true,
                },
              )} FLOWER`}</p>
            </div>
            <div
              className="flex justify-between"
              style={{
                borderBottom: "1px solid #ead4aa",
                padding: "5px 5px 5px 2px",
              }}
            >
              <span className="text-xs">
                {t("bumpkinTrade.youWillReceive")}
              </span>
              <p className="text-xs font-secondary">{`${formatNumber(
                new Decimal(price).mul(1 - MARKETPLACE_TAX),
                {
                  decimalPlaces: 4,
                  showTrailingZeros: true,
                },
              )} FLOWER`}</p>
            </div>
            <div
              className="flex justify-between"
              style={{
                padding: "5px 5px 5px 2px",
              }}
            >
              <span className="text-xs">{`Trade Points earned`}</span>
              <div className="flex flex-row">
                <p className="text-xs font-secondary mr-1">{`${formatNumber(
                  new Decimal(estTradePoints),
                  {
                    decimalPlaces: 2,
                  },
                )}`}</p>
                <img src={ITEM_DETAILS["Trade Point"].image} />
              </div>
            </div>
            <Label type="default" icon={lockIcon} className="my-1 -ml-0.5">
              {t("marketplace.itemSecured")}
            </Label>
            <div className="text-xxs">
              {t("marketplace.itemSecuredWarning")}
            </div>
          </div>

          <div className="flex space-x-1">
            <Button onClick={onClose}>{t("close")}</Button>
            <Button
              disabled={!canSubmitListing}
              onClick={submitListing}
              className="relative"
            >
              <span>{t("list")}</span>
            </Button>
          </div>
        </>
      )}
    </div>
  );
};
