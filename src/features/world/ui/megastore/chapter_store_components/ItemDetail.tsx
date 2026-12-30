import React, { useContext, useLayoutEffect, useState } from "react";
import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import Decimal from "decimal.js-light";
import type { InventoryItemName } from "features/game/types/game";

import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { InnerPanel } from "components/ui/Panel";
import classNames from "classnames";
import { Button } from "components/ui/Button";
import type { BuffLabel } from "features/game/types";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { gameAnalytics } from "lib/gameAnalytics";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  getCurrentChapter,
  getChapterTicket,
} from "features/game/types/chapters";
import confetti from "canvas-confetti";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import {
  MEGASTORE,
  type ChapterStoreCollectible,
  type ChapterStoreItem,
  type ChapterStoreWearable,
} from "features/game/types/megastore";
import { getItemDescription } from "../ChapterStore";
import { getKeys } from "lib/object";
import { SFLDiscount } from "features/game/lib/SFLDiscount";
import {
  getChapterItemsCrafted,
  getChapterPurchaseCount,
  getStoreItemOwnedCount,
  isKeyBoughtWithinChapter,
} from "features/game/events/landExpansion/buyChapterItem";
import {
  isDisplayableRewardBoxName,
  isRewardBoxName,
} from "features/game/types/rewardBoxes";
import { secondsToString } from "lib/utils/time";
import {
  WEARABLE_RELEASES,
  INVENTORY_RELEASES,
} from "features/game/types/withdrawables";

import lockIcon from "assets/icons/lock.png";
import { ChestRewardsList } from "components/ui/ChestRewardsList";
import { playActionSound } from "lib/utils/actionSounds";

interface ItemOverlayProps {
  item: ChapterStoreItem;
  image: string;
  isWearable: boolean;
  buff?: BuffLabel[];
  tier?: "basic" | "rare" | "epic" | "mega";
  isVisible: boolean;
  onClose: () => void;
  readonly?: boolean;
}

const _sflBalance = (state: MachineState) => state.context.state.balance;
const _inventory = (state: MachineState) => state.context.state.inventory;
const _coins = (state: MachineState) => state.context.state.coins;
const _state = (state: MachineState) => state.context.state;

export const ItemDetail: React.FC<ItemOverlayProps> = ({
  item,
  tier,
  image,
  buff,
  isWearable,
  isVisible,
  onClose,
  readonly,
}) => {
  const { shortcutItem, gameService, showAnimations } = useContext(Context);
  const sflBalance = useSelector(gameService, _sflBalance);
  const inventory = useSelector(gameService, _inventory);
  const coinBalance = useSelector(gameService, _coins);
  const state = useSelector(gameService, _state);
  const [imageWidth, setImageWidth] = useState<number>(0);
  const [showSuccess, setShowSuccess] = useState<boolean>(false);
  const [confirmBuy, setConfirmBuy] = useState<boolean>(false);
  const [showRewards, setShowRewards] = useState<boolean>(false);

  const now = useNow();
  const currentChapter = getCurrentChapter(now);
  const chapterTicket = getChapterTicket(now);
  const seasonalStore = MEGASTORE[currentChapter];
  const tiers =
    tier === "basic"
      ? "basic"
      : tier === "rare"
        ? "rare"
        : tier === "epic"
          ? "epic"
          : tier === "mega"
            ? "mega"
            : "basic";

  const seasonalCollectiblesCrafted = getChapterItemsCrafted(
    state,
    seasonalStore,
    "collectible",
    tiers,
    true,
  );
  const seasonalWearablesCrafted = getChapterItemsCrafted(
    state,
    seasonalStore,
    "wearable",
    tiers,
    true,
  );
  const seasonalItemsCrafted =
    seasonalCollectiblesCrafted + seasonalWearablesCrafted;

  const itemName = isWearable
    ? (item as ChapterStoreWearable)?.wearable
    : (item as ChapterStoreCollectible)?.collectible;
  const rewardBoxName =
    itemName && isDisplayableRewardBoxName(itemName) ? itemName : undefined;

  const reduction = isKeyBoughtWithinChapter(state, tiers, now, true) ? 0 : 1;
  const isRareUnlocked =
    tiers === "rare" &&
    seasonalItemsCrafted - reduction >= seasonalStore.rare.requirement;
  const isEpicUnlocked =
    tiers === "epic" &&
    seasonalItemsCrafted - reduction >= seasonalStore.epic.requirement;
  const isMegaUnlocked =
    tier === "mega" &&
    seasonalItemsCrafted - reduction >= seasonalStore.mega.requirement;

  const boughtAt = state.megastore?.boughtAt[itemName] ?? 0;
  const itemInCooldown = !!boughtAt && boughtAt + (item?.cooldownMs ?? 0) > now;

  const chapterPurchaseCount = getChapterPurchaseCount({
    game: state,
    itemName,
    currentChapter,
    now,
  });

  // Items with an `inventoryLimit` can't be re-bought once the player owns that
  // many copies — including copies from a previous chapter or other source.
  const isInventoryLimitReached =
    !!item &&
    item.inventoryLimit !== undefined &&
    getStoreItemOwnedCount(state, item) >= item.inventoryLimit;

  const description = getItemDescription(item, state);
  const { sfl = 0, coins: coinsCost = 0 } = item?.cost || {};
  const itemReq = item?.cost?.items;
  const displayedImageWidth = isWearable ? PIXEL_SCALE * 50 : imageWidth;

  useLayoutEffect(() => {
    if (isWearable) return;

    const imgElement = new Image();

    imgElement.onload = function () {
      const trueWidth = imgElement.width;
      const scaledWidth = trueWidth * PIXEL_SCALE;

      setImageWidth(scaledWidth);
    };

    imgElement.src = image;
  }, [image, isWearable]);

  const canBuy = () => {
    if (!item) return false;

    if (item.cooldownMs) {
      if (itemInCooldown) return false;
    }

    if (tier !== "basic") {
      if (tier === "rare" && !isRareUnlocked) return false;
      if (tier === "epic" && !isEpicUnlocked) return false;
      if (tier === "mega" && !isMegaUnlocked) return false;
    }

    // Items with an explicit `limit` are capped per chapter. Items without `limit` are unlimited.
    if (item.limit !== undefined) {
      if (chapterPurchaseCount >= item.limit) {
        return false;
      }
    }

    // Items with an `inventoryLimit` can't be bought once already owned.
    if (isInventoryLimitReached) return false;

    if (itemReq) {
      const hasRequirements = getKeys(itemReq).every((name) => {
        const amount = itemReq[name] || new Decimal(0);
        const count = inventory[name] || new Decimal(0);
        return count.gte(amount);
      });
      if (!hasRequirements) return false;
    }

    if (coinsCost > 0 && coinBalance < coinsCost) {
      return false;
    }

    return sflBalance.greaterThanOrEqualTo(
      SFLDiscount(state, new Decimal(sfl), now),
    );
  };

  const trackAnalytics = () => {
    if (!item) return;
    const type = isWearable ? "Wearable" : "Collectible";
    const currency =
      item.cost.sfl !== 0
        ? "SFL"
        : coinsCost > 0
          ? "Coins"
          : item.cost.sfl === 0 && (item.cost?.items[chapterTicket] ?? 0) > 0
            ? "Seasonal Ticket"
            : "SFL";
    const price =
      item.cost.sfl !== 0
        ? sfl
        : coinsCost > 0
          ? coinsCost
          : item.cost.sfl === 0 && (item.cost?.items[chapterTicket] ?? 0) > 0
            ? (item.cost?.items[chapterTicket] ?? 0)
            : sfl;
    const itemName = isWearable
      ? (item as ChapterStoreWearable).wearable
      : (item as ChapterStoreCollectible).collectible;

    gameAnalytics.trackSink({
      currency,
      amount: price,
      item: itemName,
      type,
    });

    if (!isWearable) {
      const itemName = (item as ChapterStoreCollectible).collectible;
      const count = inventory[itemName]?.toNumber() ?? 1;
      gameAnalytics.trackMilestone({
        event: `Crafting:Collectible:${itemName}${count}`,
      });
    }
  };
  const { t } = useAppTranslation();
  const handleBuy = () => {
    if (!item || !itemName) return;

    gameService.send({
      type: "chapterItem.bought",
      name: itemName,
      tier: tiers,
    });
    playActionSound("buy");

    if (!isWearable) {
      shortcutItem(itemName as InventoryItemName);
    }

    if (showAnimations) confetti();
    trackAnalytics();
    setShowSuccess(true);
    setConfirmBuy(false);

    if (itemName && isRewardBoxName(itemName)) {
      onClose();
    }
  };

  const buttonHandler = () => {
    if (!confirmBuy) {
      setConfirmBuy(true);
      return;
    }

    handleBuy();
  };

  const getSuccessCopy = () => {
    if (isWearable) {
      return t("megaStore.wearable");
    }

    return t("megaStore.collectible");
  };

  const getButtonLabel = () => {
    if (confirmBuy) {
      return isWearable
        ? t("confirmBuy.wearable")
        : t("confirmBuy.collectible");
    }

    return isWearable ? t("buy.wearable") : t("buy.collectible");
  };

  const isTradeable = isWearable
    ? !!WEARABLE_RELEASES[(item as ChapterStoreWearable)?.wearable]
    : !!INVENTORY_RELEASES[(item as ChapterStoreCollectible)?.collectible];

  const renderItemRequirements = () => (
    <>
      {itemName && item?.cooldownMs ? (
        <Label
          type={itemInCooldown ? "danger" : "default"}
          className="text-xxs"
        >
          {t("megastore.limit", {
            time: secondsToString(
              itemInCooldown
                ? (item.cooldownMs - (now - boughtAt)) / 1000
                : item.cooldownMs / 1000,
              {
                length: "short",
              },
            ),
          })}
        </Label>
      ) : isInventoryLimitReached ? (
        <Label type="danger" className="text-xxs">
          {t("season.megastore.alreadyOwned")}
        </Label>
      ) : item?.limit === undefined ? null : (
        <Label
          type={chapterPurchaseCount >= item.limit ? "danger" : "default"}
          className="text-xxs"
        >
          {t("season.megastore.crafting.limit", {
            limit: Math.min(chapterPurchaseCount, item.limit),
          })}
        </Label>
      )}
      {(itemReq || !isTradeable) && (
        <div className="flex w-full flex-col items-start gap-1">
          {itemReq && (
            <div className="flex content-start flex-col flex-wrap gap-1">
              {getKeys(itemReq).map((itemName, index) => {
                return (
                  <RequirementLabel
                    key={index}
                    type="item"
                    item={itemName}
                    showLabel
                    balance={inventory[itemName] ?? new Decimal(0)}
                    requirement={new Decimal(itemReq[itemName] ?? 0)}
                  />
                );
              })}
            </div>
          )}
          {!isTradeable && (
            <Label type="formula" icon={lockIcon} className="text-xxs">
              {t("season.megastore.nonTradeable")}
            </Label>
          )}
        </div>
      )}
      {item && sfl !== 0 && (
        <div className="flex flex-1 items-end">
          {/* FLOWER */}
          <RequirementLabel
            type="sfl"
            balance={sflBalance}
            requirement={SFLDiscount(state, new Decimal(item.cost.sfl), now)}
          />
        </div>
      )}
      {item && coinsCost > 0 && (
        <div className="flex flex-1 items-end">
          <RequirementLabel
            type="coins"
            balance={coinBalance}
            requirement={coinsCost}
          />
        </div>
      )}
    </>
  );

  const renderBuyActions = () =>
    !readonly && (
      <>
        {!showSuccess && (
          <div
            className={classNames("flex w-full", {
              "space-x-1": confirmBuy,
            })}
          >
            {confirmBuy && (
              <Button onClick={() => setConfirmBuy(false)}>
                {t("cancel")}
              </Button>
            )}

            <Button
              disabled={!canBuy() || (itemName && !!itemInCooldown)}
              onClick={buttonHandler}
            >
              {getButtonLabel()}
            </Button>
          </div>
        )}
        {showSuccess && (
          <div className="flex flex-col space-y-1">
            <span className="p-2 text-xs">{getSuccessCopy()}</span>
            <Button onClick={onClose}>{t("ok")}</Button>
          </div>
        )}
      </>
    );

  if (rewardBoxName) {
    return (
      <InnerPanel className="shadow">
        {isVisible && (
          <>
            <div className="flex flex-col items-center space-y-2">
              <div className="flex items-center w-full">
                <div style={{ width: `${PIXEL_SCALE * 9}px` }} />
                <span className="flex-1 text-center">{itemName}</span>
                <img
                  src={SUNNYSIDE.icons.close}
                  className="cursor-pointer"
                  onClick={onClose}
                  style={{
                    width: `${PIXEL_SCALE * 9}px`,
                  }}
                />
              </div>

              {!showSuccess && (
                <div className="w-full p-2 px-1 space-y-2">
                  {showRewards ? (
                    <div
                      className="max-h-[150px] overflow-y-auto scrollable pr-1 cursor-pointer"
                      onClick={() => setShowRewards(false)}
                    >
                      <ChestRewardsList
                        type={rewardBoxName}
                        showDescription={false}
                        isFirstInMultiList
                      />
                    </div>
                  ) : (
                    <div
                      className="flex items-center space-x-2 cursor-pointer"
                      onClick={() => setShowRewards(true)}
                    >
                      <div
                        className="relative rounded-md overflow-hidden shadow-md flex justify-center items-center shrink-0"
                        style={{
                          width: `${PIXEL_SCALE * 24}px`,
                          height: `${PIXEL_SCALE * 24}px`,
                          backgroundImage: `url(${SUNNYSIDE.ui.grey_background})`,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                        }}
                      >
                        <img
                          src={image}
                          alt={itemName}
                          style={{
                            width: `${Math.min(imageWidth, PIXEL_SCALE * 20)}px`,
                          }}
                        />
                      </div>
                      {description && (
                        <span className="text-xs leading-none flex-1">
                          {description}
                        </span>
                      )}
                      <Label type="default" className="shrink-0">
                        {t("rewards")}
                      </Label>
                    </div>
                  )}

                  {renderItemRequirements()}
                </div>
              )}
            </div>

            {renderBuyActions()}
          </>
        )}
      </InnerPanel>
    );
  }

  return (
    <InnerPanel className="shadow">
      {isVisible && (
        <>
          <div className="flex flex-col items-center space-y-2">
            <div className="flex items-center w-full">
              <div style={{ width: `${PIXEL_SCALE * 9}px` }} />
              <span className="flex-1 text-center">{itemName}</span>
              <img
                src={SUNNYSIDE.icons.close}
                className="cursor-pointer"
                onClick={onClose}
                style={{
                  width: `${PIXEL_SCALE * 9}px`,
                }}
              />
            </div>
            {!showSuccess && (
              <div className="w-full p-2 px-1">
                <div className="flex">
                  <div
                    className="w-[40%] relative min-w-[40%] rounded-md overflow-hidden shadow-md mr-2 flex justify-center items-center h-32"
                    style={
                      !isWearable
                        ? {
                            backgroundImage: `url(${SUNNYSIDE.ui.grey_background})`,
                            backgroundSize: "cover",
                            backgroundPosition: "center",
                          }
                        : {}
                    }
                  >
                    <img
                      src={image}
                      alt={itemName}
                      className={"w-full"}
                      style={{
                        width: `${displayedImageWidth}px`,
                      }}
                    />
                  </div>
                  <div className="flex flex-col space-y-2">
                    {!!buff && (
                      <div className="flex content-start flex-col sm:flex-row sm:flex-wrap gap-2">
                        {buff.map(
                          (
                            {
                              labelType,
                              boostTypeIcon,
                              boostedItemIcon,
                              shortDescription,
                            },
                            index,
                          ) => (
                            <Label
                              key={index}
                              type={labelType}
                              icon={boostTypeIcon}
                              secondaryIcon={boostedItemIcon}
                            >
                              {shortDescription}
                            </Label>
                          ),
                        )}
                      </div>
                    )}
                    {description && (
                      <span className="text-xs leading-none">
                        {description}
                      </span>
                    )}
                    {renderItemRequirements()}
                  </div>
                </div>
              </div>
            )}
          </div>
          {renderBuyActions()}
        </>
      )}
    </InnerPanel>
  );
};
