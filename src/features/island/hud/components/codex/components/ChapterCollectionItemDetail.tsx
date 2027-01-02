import React from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { useLocation, useNavigate } from "react-router";
import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import { SquareIcon } from "components/ui/SquareIcon";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { BUMPKIN_ITEM_BUFF_LABELS } from "features/game/types/bumpkinItemBuffs";
import { COLLECTIBLE_BUFF_LABELS } from "features/game/types/collectibleItemBuffs";
import {
  type ChapterItemSourceKey,
  getChapterItemSource,
} from "features/game/types/collections";
import {
  type ChapterName,
  hasChapterEnded,
} from "features/game/types/chapters";
import type { EventCollectionName } from "features/game/types/eventCollections";
import { useNow } from "lib/utils/hooks/useNow";
import { useSound } from "lib/utils/hooks/useSound";
import type { GameState, InventoryItemName } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { type BumpkinItem, ITEM_IDS } from "features/game/types/bumpkin";
import { KNOWN_IDS } from "features/game/types";
import { getWearableImage } from "features/game/lib/getWearableImage";
import {
  WEARABLE_RELEASES,
  INVENTORY_RELEASES,
} from "features/game/types/withdrawables";

export type ChapterCollectionItemType = "collectible" | "wearable";

export type CollectionSource =
  | { chapter: ChapterName }
  | { event: EventCollectionName };

type ContentProps = {
  itemName: InventoryItemName | BumpkinItem;
  type: ChapterCollectionItemType;
  collection: CollectionSource;
  state: GameState;
  onClose: () => void;
};

const HOW_TO_OBTAIN_I18N_KEY: Record<
  Exclude<ChapterItemSourceKey, "unknown">,
  TranslationKeys
> = {
  megastore: "season.codex.howToObtain.megastore",
  mutants: "season.codex.howToObtain.mutants",
  track: "season.codex.howToObtain.track",
  auctioneer: "season.codex.howToObtain.auctioneer",
  vipGift: "season.codex.howToObtain.vipGift",
  other: "season.codex.howToObtain.unknown",
};

const ChapterCollectionItemDetailContent: React.FC<ContentProps> = ({
  itemName,
  type,
  collection,
  state,
  onClose,
}) => {
  const { t } = useAppTranslation();
  const now = useNow({ live: true });
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Event collections only list past events, so treat them as ended
  const chapterEnded =
    "event" in collection || hasChapterEnded(collection.chapter, now);
  const { source } =
    "chapter" in collection
      ? getChapterItemSource(collection.chapter, itemName, type)
      : { source: "unknown" as const };

  const image =
    type === "wearable"
      ? getWearableImage(itemName as BumpkinItem)
      : (ITEM_DETAILS[itemName as InventoryItemName]?.image ?? "");

  const buff =
    type === "wearable"
      ? BUMPKIN_ITEM_BUFF_LABELS[itemName as BumpkinItem]
      : COLLECTIBLE_BUFF_LABELS[itemName as InventoryItemName]?.(state);

  const howToObtainKey =
    source === "unknown" ? null : HOW_TO_OBTAIN_I18N_KEY[source];

  const isTradable =
    type === "wearable"
      ? !!WEARABLE_RELEASES[itemName as BumpkinItem]
      : !!INVENTORY_RELEASES[itemName as InventoryItemName];

  const marketplaceId =
    type === "collectible"
      ? KNOWN_IDS[itemName as InventoryItemName]
      : ITEM_IDS[itemName as BumpkinItem];
  const marketplaceCollection =
    type === "collectible" ? "collectibles" : "wearables";
  const isWorldRoute = pathname.startsWith("/world");
  const marketplaceUrl =
    typeof marketplaceId === "number"
      ? `${isWorldRoute ? "/world" : ""}/marketplace/${marketplaceCollection}/${marketplaceId}`
      : null;

  return (
    <InnerPanel
      className="drop-shadow-lg cursor-pointer"
      style={{ maxWidth: "16rem" }}
    >
      <div className="flex flex-col space-y-2 p-1">
        {/* Header: icon + name */}
        <div className="flex items-center gap-1">
          <SquareIcon icon={image} width={9} />
          <Label type="transparent" className="ml-2">
            <span className="text-xs">{itemName}</span>
          </Label>
        </div>

        {!!buff && buff.length > 0 && (
          <div className="flex flex-col gap-1">
            {buff.map(
              ({
                labelType,
                boostTypeIcon,
                boostedItemIcon,
                shortDescription,
              }) => (
                <Label
                  key={shortDescription}
                  type={labelType}
                  icon={boostTypeIcon}
                  secondaryIcon={boostedItemIcon}
                  className="mr-1"
                >
                  {shortDescription}
                </Label>
              ),
            )}
          </div>
        )}

        {chapterEnded ? (
          isTradable && marketplaceUrl ? (
            <span
              className="cursor-pointer underline text-xxs pb-1"
              onClick={() => {
                navigate(marketplaceUrl);
                onClose();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  navigate(marketplaceUrl);
                  onClose();
                }
              }}
              role="button"
              tabIndex={0}
            >
              {t("season.codex.buyOnMarketplace")}
            </span>
          ) : null
        ) : (
          <>
            {howToObtainKey && (
              <p className="text-xs pb-1">{t(howToObtainKey)}</p>
            )}
            {source === "unknown" && (
              <p className="text-xs pb-1">
                {t("season.codex.howToObtain.unknown")}
              </p>
            )}
          </>
        )}
      </div>
    </InnerPanel>
  );
};

type PopoverProps = ContentProps & {
  children: React.ReactNode;
};

export const ChapterCollectionItemPopover: React.FC<PopoverProps> = ({
  itemName,
  type,
  collection,
  state,
  children,
  onClose,
}) => {
  const button = useSound("button");

  return (
    <Popover>
      <PopoverButton
        as="div"
        className="cursor-pointer"
        onClick={() => button.play()}
      >
        {children}
      </PopoverButton>
      <PopoverPanel anchor={{ to: "right start" }} className="flex">
        <ChapterCollectionItemDetailContent
          itemName={itemName}
          type={type}
          collection={collection}
          state={state}
          onClose={onClose}
        />
      </PopoverPanel>
    </Popover>
  );
};
