import React, { useContext, useState } from "react";
import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import {
  getMarketPrice,
  getResourceTax,
  type TradeableDetails,
} from "features/game/types/marketplace";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { translate } from "lib/i18n/translate";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { getKeys } from "lib/object";
import type { TradeableDisplay } from "../lib/tradeables";
import { toTraitValueId } from "../lib/marketplaceFilters";

import grassBg from "assets/ui/3x3_bg.png";
import brownBg from "assets/brand/brown_background.png";
import lockIcon from "assets/icons/lock.png";
import bwHeart from "assets/icons/bw_heart.png";
import crownIcon from "assets/icons/vip.webp";
import petNFTEggMarketplace from "assets/pets/pet-nft-egg-marketplace.webp";

import type { InventoryItemName } from "features/game/types/game";
import { isTradeResource } from "features/game/actions/tradeLimits";
import { useParams } from "react-router";
import { TradeableStats } from "./TradeableStats";
import { formatDateRange, secondsToString } from "lib/utils/time";
import {
  WEARABLE_RELEASES,
  INVENTORY_RELEASES,
  getPetReleases,
} from "features/game/types/withdrawables";
import {
  BUMPKIN_ITEM_PART,
  type BumpkinItem,
} from "features/game/types/bumpkin";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import { Context } from "features/game/GameProvider";
import { useVipAccess } from "lib/utils/hooks/useVipAccess";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { NoticeboardItems } from "features/world/ui/kingdom/KingdomNoticeboard";
import classNames from "classnames";
import {
  pixelGreenBorderStyle,
  pixelVibrantBorderStyle,
} from "features/game/lib/style";
import { useGame } from "features/game/GameProvider";
import {
  getPetLevel,
  getPetNFTReleaseDate,
  PET_CATEGORIES,
  type PetCategory,
} from "features/game/types/pets";
import { getPetTraits } from "features/pets/data/getPetTraits";
import type { PetTraits } from "features/pets/data/types";
import {
  getPetCategoryLabel,
  getPetTraitValueLabel,
  getPetTypeLabel,
} from "features/island/pets/lib/petLabels";
import type { Bud } from "lib/buds/types";
import { getBudTraits } from "features/game/types/budBuffs";
import { setPrecision } from "lib/utils/formatNumber";
import { useNow } from "lib/utils/hooks/useNow";
import {
  CHAPTER_CROP_WEEK,
  CHAPTER_CROP_WEEK_CROP,
} from "features/game/types/chapterCropWeek";
import {
  MinigameCurrencyDisclaimerPanel,
  showsMinigameCurrencyDisclaimer,
} from "./MinigameCurrencyDisclaimerPanel";
import { MINIGAME_TOKEN_IMAGE_FALLBACK } from "features/minigame/lib/minigameTokenIcons";
import { useSound } from "lib/utils/hooks/useSound";

const formatLocalDate = (date: Date, language: string) => {
  return date.toLocaleDateString(language, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
};

const getPetTraitLabels = (traits: PetTraits & PetCategory) => [
  getPetTypeLabel(traits.type),
  getPetCategoryLabel(traits.primary),
  ...(traits.secondary ? [getPetCategoryLabel(traits.secondary)] : []),
  ...(traits.tertiary ? [getPetCategoryLabel(traits.tertiary)] : []),
  getPetTraitValueLabel("bib", traits.bib),
  getPetTraitValueLabel("aura", traits.aura),
  getPetTraitValueLabel("fur", traits.fur),
  getPetTraitValueLabel("accessory", traits.accessory),
];

const BUD_TRAIT_PREFIX = {
  type: "bud.type",
  colour: "colour",
  ears: "bud.ears",
  stem: "bud.stem",
  aura: "bud.aura",
} as const;

const getBudTraitLabels = (bud: Bud) =>
  getKeys(BUD_TRAIT_PREFIX).map((trait) =>
    // bud.aura.no-aura reads "None" for the marketplace filter, too bare here
    trait === "aura" && bud.aura === "No Aura"
      ? translate("pets.noAura")
      : translate(
          `${BUD_TRAIT_PREFIX[trait]}.${toTraitValueId(bud[trait])}` as TranslationKeys,
        ),
  );

export const getNFTTraits = (
  display?: TradeableDisplay,
): {
  revealDate: Date | undefined;
  tradeDate: Date | undefined;
  traits: (PetTraits & PetCategory) | Bud | undefined;
} => {
  if (!display || (display.type !== "pets" && display.type !== "buds")) {
    return { revealDate: undefined, traits: undefined, tradeDate: undefined };
  }

  const id = Number(display.name.split("#")[1]);

  if (Number.isNaN(id)) {
    return { revealDate: undefined, traits: undefined, tradeDate: undefined };
  }

  if (display.type === "buds") {
    return {
      revealDate: undefined,
      traits: getBudTraits(id),
      tradeDate: undefined,
    };
  }

  const traits = getPetTraits(id);

  const petType = traits?.type;
  const petCategories = petType ? PET_CATEGORIES[petType] : undefined;
  const combinedTraits: (PetTraits & PetCategory) | undefined =
    traits && petCategories
      ? {
          type: traits.type,
          primary: petCategories.primary,
          secondary: petCategories.secondary,
          tertiary: petCategories.tertiary,
          bib: traits.bib,
          aura: traits.aura,
          fur: traits.fur,
          accessory: traits.accessory,
        }
      : undefined;

  const { tradeAt } = getPetReleases(id);

  return {
    revealDate: getPetNFTReleaseDate(id, Date.now()),
    traits: combinedTraits,
    tradeDate: tradeAt,
  };
};

export const TradeableImage: React.FC<{
  display: TradeableDisplay;
  supply?: number;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}> = ({ display, supply, isFavorite = false, onToggleFavorite }) => {
  const { t } = useAppTranslation();
  const params = useParams();
  const isTradeResourceItem = isTradeResource(
    display.name as InventoryItemName,
  );
  const isCluckCoin = display.name === "CluckCoin";
  const useResourceBackdrop =
    params.collection === "wearables" || isTradeResourceItem || isCluckCoin;
  // Track the URL we currently render so we can mutate it if the image fails to load.
  const [imageSrc, setImageSrc] = useState<string>(display.image);
  // Remember the most recent prop value; when the user navigates to a new item we reset the image.
  const [lastDisplayImage, setLastDisplayImage] = useState<string>(
    display.image,
  );
  if (lastDisplayImage !== display.image) {
    setImageSrc(display.image);
    setLastDisplayImage(display.image);
  }
  // Pets have a dedicated egg artwork fallback while other tradeables keep their default imagery.
  const fallbackImage =
    display.type === "pets" ? petNFTEggMarketplace : undefined;
  const favoriteLabel = isFavorite
    ? t("marketplace.removeFromFavorites")
    : t("marketplace.addToFavorites");
  const favoriteIcon = isFavorite ? SUNNYSIDE.icons.heart : bwHeart;
  const button = useSound("button");
  const [favoriteFeedback, setFavoriteFeedback] = useState<
    "added" | "removed"
  >();

  React.useEffect(() => {
    if (!favoriteFeedback) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setFavoriteFeedback(undefined);
    }, 1250);

    return () => window.clearTimeout(timeout);
  }, [favoriteFeedback]);

  const [prevName, setPrevName] = useState(display.name);
  if (prevName !== display.name) {
    setPrevName(display.name);
    setFavoriteFeedback(undefined);
  }

  const isBumpkinBackground = display.name.includes("Background");
  const itemBackground = useResourceBackdrop ? brownBg : grassBg;
  const background =
    display.type === "buds" ||
    display.type === "pets" ||
    display.type === "economies"
      ? display.image
      : itemBackground;
  const showFullImage =
    isBumpkinBackground ||
    display.type === "buds" ||
    display.type === "pets" ||
    display.type === "economies";

  const [isPortrait, setIsPortrait] = React.useState(false);

  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    setIsPortrait(img.naturalHeight > img.naturalWidth);
  };

  return (
    <InnerPanel className="w-full flex relative mb-1" style={{ padding: 0 }}>
      <div
        className={classNames(
          "flex flex-wrap absolute top-2",
          onToggleFavorite ? "left-2" : "right-2",
        )}
      >
        {supply && (!isTradeResourceItem || isCluckCoin) ? (
          <Label type="default">{t("marketplace.supply", { supply })}</Label>
        ) : null}
      </div>
      {onToggleFavorite && (
        <>
          <button
            type="button"
            aria-label={favoriteLabel}
            title={favoriteLabel}
            className="absolute bottom-4 right-4 h-8 w-8 cursor-pointer border-0 bg-transparent p-0 hover:img-highlight"
            onClick={(event) => {
              event.stopPropagation();
              button.play();
              setFavoriteFeedback(isFavorite ? "removed" : "added");
              onToggleFavorite();
            }}
          >
            <img src={favoriteIcon} alt="" className="h-full w-full" />
          </button>
          {favoriteFeedback && (
            <Label
              type={favoriteFeedback === "added" ? "success" : "default"}
              className="absolute bottom-14 -right-6 z-[1] pointer-events-none whitespace-nowrap"
            >
              {favoriteFeedback === "added"
                ? t("marketplace.addedToFavourites")
                : t("marketplace.removedFromFavourites")}
            </Label>
          )}
        </>
      )}
      <img
        src={showFullImage ? imageSrc : background}
        className="w-full rounded-sm"
        onError={(e) => {
          if (
            display.type === "economies" &&
            display.minigameCurrencyKey &&
            imageSrc !== MINIGAME_TOKEN_IMAGE_FALLBACK
          ) {
            setImageSrc(MINIGAME_TOKEN_IMAGE_FALLBACK);
            e.currentTarget.src = MINIGAME_TOKEN_IMAGE_FALLBACK;
            return;
          }
          // Swap to the fallback only once to avoid infinite error loops.
          if (!fallbackImage || imageSrc === fallbackImage) {
            return;
          }

          setImageSrc(fallbackImage);
          e.currentTarget.src = fallbackImage;
        }}
      />
      {!showFullImage && (
        <img
          src={display.image}
          className={`absolute ${isPortrait ? "h-1/2" : "w-1/3"}`}
          style={{
            left: "50%",
            transform: "translate(-50%, 50%)",
            bottom: "50%",
          }}
          onLoad={handleImageLoad}
          onError={(e) => {
            if (display.type === "economies" && display.minigameCurrencyKey) {
              if (e.currentTarget.src !== MINIGAME_TOKEN_IMAGE_FALLBACK) {
                e.currentTarget.src = MINIGAME_TOKEN_IMAGE_FALLBACK;
              }
            }
          }}
        />
      )}
    </InnerPanel>
  );
};

export const TradeableDescription: React.FC<{
  display: TradeableDisplay;
  tradeable?: TradeableDetails;
  hideLimited?: boolean;
}> = ({ display, tradeable, hideLimited }) => {
  const { t, i18n } = useAppTranslation();
  const formatDate = (date: Date) => formatLocalDate(date, i18n.language);
  const { gameService } = useContext(Context);
  const now = useNow();

  // VIP players can trade items before their public trade date.
  const hasVipAccess = useVipAccess({
    game: gameService.getSnapshot().context.state,
    type: "full",
  });

  let tradeAt = undefined;
  let withdrawAt = undefined;
  if (tradeable?.collection === "wearables") {
    tradeAt = WEARABLE_RELEASES[display.name as BumpkinItem]?.tradeAt;
    withdrawAt = WEARABLE_RELEASES[display.name as BumpkinItem]?.withdrawAt;
  }

  if (tradeable?.collection === "collectibles") {
    tradeAt = INVENTORY_RELEASES[display.name as InventoryItemName]?.tradeAt;
    withdrawAt =
      INVENTORY_RELEASES[display.name as InventoryItemName]?.withdrawAt;
  }

  if (tradeable?.collection === "pets") {
    const petId = Number(display.name.split("#")[1]);
    if (!Number.isNaN(petId)) {
      const releases = getPetReleases(petId);
      tradeAt = releases.tradeAt;
      withdrawAt = releases.withdrawAt;
    }
  }

  // Item is tradeable once its trade date passes, or immediately for VIP players.
  const canTrade = !!tradeAt && (tradeAt <= new Date(now) || hasVipAccess);
  const canWithdraw = !!withdrawAt && withdrawAt <= new Date(now);

  const isWearable = display.type === "wearables";
  const isCollectible = display.type === "collectibles";
  const isResource =
    isTradeResource(display.name as InventoryItemName) ||
    display.name === "CluckCoin";

  const { revealDate, traits, tradeDate } = getNFTTraits(display);

  return (
    <>
      <InnerPanel className="mb-1">
        <div className="p-2">
          <Label type="default" className="mb-1" icon={SUNNYSIDE.icons.search}>
            {t("marketplace.description")}
          </Label>
          <div className="flex flex-col space-y-1">
            <p className="text-xs mb-1">{display.description}</p>
            {display.type === "economies" &&
              tradeable?.collection === "economies" &&
              tradeable.economy && (
                <p className="text-xs mb-1">
                  <a
                    className="underline text-blue-700"
                    href={`#/economy/${encodeURIComponent(tradeable.economy)}`}
                  >
                    {t("marketplace.economies.openDashboard")}
                  </a>
                </p>
              )}
            <div className="flex flex-col space-y-1">
              {isWearable ? (
                <div className="flex items-center space-x-1">
                  <Label type="default">{t("wearable")}</Label>
                  <Label type="default" className="capitalize">
                    {BUMPKIN_ITEM_PART[display.name as BumpkinItem]}
                  </Label>
                </div>
              ) : isResource ? (
                <Label type="default">{t("marketplace.resource")}</Label>
              ) : (
                isCollectible && (
                  <Label type="default">{t("collectible")}</Label>
                )
              )}
              {display.type === "pets"
                ? !revealDate &&
                  display.buffs.map((buff) => (
                    <Label
                      key={buff.shortDescription}
                      icon={buff.boostTypeIcon}
                      secondaryIcon={buff.boostedItemIcon}
                      type={buff.labelType}
                    >
                      {buff.shortDescription}
                    </Label>
                  ))
                : display.buffs.map((buff) => (
                    <Label
                      key={buff.shortDescription}
                      icon={buff.boostTypeIcon}
                      secondaryIcon={buff.boostedItemIcon}
                      type={buff.labelType}
                    >
                      {buff.shortDescription}
                    </Label>
                  ))}
              {tradeable?.collection === "pets" && !revealDate && (
                <Label type="info">
                  {t("marketplace.pet.level", {
                    level: getPetLevel(tradeable.experience ?? 0).level,
                  })}
                </Label>
              )}
              {(display?.type === "pets" || display?.type === "buds") &&
                (revealDate ? (
                  <Label type="default">
                    {t("marketplace.pet.reveal.date", {
                      date: formatDate(revealDate),
                    })}
                  </Label>
                ) : traits ? (
                  <div className="flex flex-row flex-wrap gap-1">
                    {("primary" in traits
                      ? getPetTraitLabels(traits)
                      : getBudTraitLabels(traits)
                    ).map((label, index) => (
                      <Label key={`${index}-${label}`} type="default">
                        {label}
                      </Label>
                    ))}
                  </div>
                ) : (
                  <Label type="danger">{t("marketplace.pet.comingSoon")}</Label>
                ))}

              {tradeDate && (
                <Label type="formula">
                  {t("marketplace.pet.trade.date", {
                    date: formatDate(tradeDate),
                  })}
                </Label>
              )}
            </div>
          </div>
          {tradeable?.expiresAt && hideLimited && (
            <div className="p-2 pl-0 pb-0">
              <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
                {t("limitsResetIn", {
                  time: secondsToString((tradeable.expiresAt - now) / 1000, {
                    length: "short",
                  }),
                })}
              </Label>
            </div>
          )}
          {tradeable?.expiresAt && !hideLimited && (
            <div className="p-2 pl-0 pb-0">
              <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
                {t("vipExpiry.timeLeft", {
                  time: secondsToString((tradeable.expiresAt - now) / 1000, {
                    length: "short",
                  }),
                })}
              </Label>
            </div>
          )}
          {tradeable &&
            (!tradeable?.isActive || (tradeAt !== undefined && !tradeAt)) && (
              <div className="p-2 pl-0 pb-0">
                <Label type="danger">{t("marketplace.notForSale")}</Label>
              </div>
            )}

          {tradeable?.isVip && (
            <div className="p-2 pl-0 pb-0">
              <Label type="danger" icon={crownIcon}>
                {t("marketplace.vipOnly")}
              </Label>
            </div>
          )}
          {!canTrade && !!tradeAt && (
            <div className="p-2 pl-0 pb-0 flex items-center justify-between  flex-wrap">
              <Label type="danger" icon={SUNNYSIDE.icons.stopwatch}>
                {t("coming.soon")}
              </Label>
              <Label type="transparent">{formatDate(tradeAt)}</Label>
            </div>
          )}
          {!canWithdraw && !!withdrawAt && (
            <div className="p-2 pl-0 pb-0 flex items-center justify-between flex-wrap">
              <Label type="danger" icon={lockIcon}>
                {t("marketplace.withdrawComingSoon")}
              </Label>
              <Label type="transparent">{formatDate(withdrawAt)}</Label>
            </div>
          )}
        </div>
      </InnerPanel>
      {display.name === CHAPTER_CROP_WEEK_CROP && (
        <div
          className="w-full flex flex-col items-center text-center text-xs p-2 mb-1 relative"
          style={{
            background: "#b65389",
            color: "#ffffff",
            ...pixelVibrantBorderStyle,
          }}
        >
          <div className="flex items-center mb-1">
            <img src={SUNNYSIDE.icons.stopwatch} className="h-4 mr-1" />
            <p>{t("chapterCropWeek.temporarilyTradeable")}</p>
          </div>
          <p>
            {formatDateRange(
              CHAPTER_CROP_WEEK.startDate,
              CHAPTER_CROP_WEEK.endDate,
            )}
          </p>
        </div>
      )}
      {showsMinigameCurrencyDisclaimer(display.name) && (
        <MinigameCurrencyDisclaimerPanel className="mb-1" />
      )}
    </>
  );
};

export const TradeableInfo: React.FC<{
  display: TradeableDisplay;
  tradeable?: TradeableDetails;
  hideLimited?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}> = ({ display, tradeable, hideLimited, isFavorite, onToggleFavorite }) => {
  return (
    <>
      <TradeableImage
        display={display}
        supply={tradeable?.supply}
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
      />
      <TradeableDescription
        display={display}
        tradeable={tradeable}
        hideLimited={hideLimited}
      />
      {display.type === "collectibles" &&
        isTradeResource(display.name as InventoryItemName) && <ResourceTaxes />}
    </>
  );
};

export const TradeableMobileInfo: React.FC<{
  display: TradeableDisplay;
  tradeable?: TradeableDetails;
  hideLimited?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}> = ({ display, tradeable, hideLimited, isFavorite, onToggleFavorite }) => {
  const marketPrice = getMarketPrice({ tradeable });
  return (
    <>
      <div className="flex justify-between gap-1 items-center">
        <TradeableImage
          display={display}
          supply={tradeable?.supply}
          isFavorite={isFavorite}
          onToggleFavorite={onToggleFavorite}
        />
        <TradeableStats
          history={tradeable?.history}
          marketPrice={marketPrice}
        />
      </div>
      <TradeableDescription
        display={display}
        tradeable={tradeable}
        hideLimited={hideLimited}
      />
    </>
  );
};

export const ResourceTaxes: React.FC = () => {
  const { t } = useAppTranslation();
  const [showModal, setShowModal] = useState(false);
  const { openModal } = useContext(ModalContext);
  const { gameState } = useGame();
  const now = useNow();
  const tax = getResourceTax({ game: gameState.context.state, now });

  return (
    <>
      <Modal show={showModal} onHide={() => setShowModal(false)}>
        <CloseButtonPanel onClose={() => setShowModal(false)}>
          <Label type="default" className="mb-1">
            {t("marketplace.economy.title")}
          </Label>
          <div className="p-1">
            <p className="text-sm mb-1">
              {t("marketplace.economy.description")}
            </p>
          </div>
          <NoticeboardItems
            items={[
              {
                icon: SUNNYSIDE.icons.cancel,
                text: t("marketplace.economy.tutorialIsland"),
              },
              {
                icon: SUNNYSIDE.icons.heart,
                text: t("marketplace.economy.petalParadise"),
              },
              {
                icon: SUNNYSIDE.icons.heart,
                text: t("marketplace.economy.desertIsland"),
              },
              {
                icon: SUNNYSIDE.icons.heart,
                text: t("marketplace.economy.volcanoIsland"),
              },
            ]}
          />
          <p className="text-xs p-1">{t("marketplace.economy.protection")}</p>
        </CloseButtonPanel>
        <div
          className={classNames(
            `w-full items-center flex  text-xs p-1 pr-4 mt-1 relative`,
          )}
          style={{
            background: "#3e8948",
            color: "#ffffff",
            ...pixelGreenBorderStyle,
          }}
        >
          <img src={crownIcon} className="w-8 mr-2" />
          <div>
            <p className="text-xs flex-1">
              {t("marketplace.vip.resourceDiscount")}
            </p>
            <span
              onClick={() => openModal("VIP_ITEMS")}
              className="underline text-xxs pb-1 pt-0.5 hover:text-blue-500 mb-2 text-white"
            >
              {t("read.more")}
            </span>
          </div>
        </div>
      </Modal>
      <InnerPanel
        className="mb-1 cursor-pointer"
        onClick={() => setShowModal(true)}
      >
        <div className="flex justify-between items-center px-1 relative">
          <div className="flex items-center ">
            <img src={lockIcon} className="w-4 mr-1" />
            <div>
              <p className="text-xs">
                {t("marketplace.resourceFee", {
                  tax: setPrecision(tax.mul(100), 2).toNumber(),
                })}
              </p>
            </div>
          </div>
        </div>
        <p className="text-xxs italic underline mb-0.5 pl-1">
          {t("marketplace.unlocks.perks")}
        </p>
      </InnerPanel>
    </>
  );
};
