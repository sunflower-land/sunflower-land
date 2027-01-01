import React, { useContext } from "react";
import type { BuildingProduct } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { Box } from "components/ui/Box";
import { SUNNYSIDE } from "assets/sunnyside";
import { Context } from "features/game/GameProvider";
import {
  type BuildingName,
  isProcessingBuilding,
} from "features/game/types/buildings";
import { playActionSound } from "lib/utils/actionSounds";

interface QueueSlotProps {
  buildingName: BuildingName;
  buildingId: string;
  item?: BuildingProduct;
  isLocked?: boolean;
  readyProducts: BuildingProduct[];
}

export const QueueSlot: React.FC<QueueSlotProps> = ({
  buildingName,
  buildingId,
  item,
  readyProducts,
}) => {
  const { gameService } = useContext(Context);

  if (!item) return <Box />;

  // Prefer the stable id: `readyAt` shifts whenever a boost window changes, so two
  // copies of the same entry can disagree on it.
  const isReady = readyProducts.some((product) =>
    product.id !== undefined && item.id !== undefined
      ? product.id === item.id
      : product.name === item.name && product.readyAt === item.readyAt,
  );

  const handleCancel = () => {
    const eventType = isProcessingBuilding(buildingName)
      ? "processedResource.cancelled"
      : "recipe.cancelled";

    gameService.send({
      type: eventType,
      buildingName,
      buildingId,
      queueItem: item,
    });
    playActionSound("pickup_item");
  };

  return (
    <div
      className={isReady ? "relative" : "relative cursor-pointer"}
      onClick={isReady ? undefined : handleCancel}
    >
      <img
        className="absolute top-1 right-1 w-4 z-10"
        src={isReady ? SUNNYSIDE.icons.confirm : SUNNYSIDE.icons.cancel}
      />
      <Box image={ITEM_DETAILS[item.name].image} />
    </div>
  );
};
