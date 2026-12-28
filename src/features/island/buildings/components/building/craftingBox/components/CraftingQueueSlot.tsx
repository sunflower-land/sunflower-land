import React from "react";
import type { CraftingQueueItem } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { Box } from "components/ui/Box";
import { SUNNYSIDE } from "assets/sunnyside";
import { getImageUrl } from "lib/utils/getImageURLS";
import { type BumpkinItem, ITEM_IDS } from "features/game/types/bumpkin";
import type { InventoryItemName } from "features/game/types/game";

interface CraftingQueueSlotProps {
  item?: CraftingQueueItem;
  readyProducts: CraftingQueueItem[];
  slotIndex?: number;
  isSelected?: boolean;
  onSelect?: (
    slotIndex: number,
    isEmpty: boolean,
    item?: CraftingQueueItem,
  ) => void;
  /** Tapping an empty slot does nothing, so it makes no sound. */
  silentWhenEmpty?: boolean;
}

export const CraftingQueueSlot: React.FC<CraftingQueueSlotProps> = ({
  item,
  readyProducts,
  slotIndex = 0,
  isSelected = false,
  onSelect,
  silentWhenEmpty,
}) => {
  if (!item) {
    return (
      <Box
        onClick={onSelect ? () => onSelect(slotIndex, true) : undefined}
        isSelected={isSelected}
        silent={silentWhenEmpty}
        className={onSelect ? "cursor-pointer" : undefined}
      />
    );
  }

  const isReady = readyProducts.some((product) => product.id === item.id);

  const image =
    item.type === "collectible"
      ? ITEM_DETAILS[item.name as InventoryItemName]?.image
      : getImageUrl(ITEM_IDS[item.name as BumpkinItem]);

  const handleClick = onSelect
    ? () => onSelect(slotIndex, false, item)
    : undefined;

  return (
    <Box
      image={image}
      isSelected={isSelected}
      onClick={handleClick}
      className={!isReady && onSelect ? "cursor-pointer" : undefined}
      secondaryImage={isReady ? SUNNYSIDE.icons.confirm : undefined}
    />
  );
};
