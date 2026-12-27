import React, { useContext, useState } from "react";
import type { BuildingProduct } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { Box } from "components/ui/Box";
import { SUNNYSIDE } from "assets/sunnyside";
import { ModalOverlay } from "components/ui/ModalOverlay";
import { useTranslation } from "react-i18next";
import { Button } from "components/ui/Button";
import { Context } from "features/game/GameProvider";
import {
  type BuildingName,
  isProcessingBuilding,
} from "features/game/types/buildings";
import { Panel } from "components/ui/Panel";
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
  const { t } = useTranslation();
  const [showConfirm, setShowConfirm] = useState(false);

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
    <>
      <div className="relative">
        {isReady && (
          <img
            className="absolute top-1 right-1 w-4 z-10"
            src={SUNNYSIDE.icons.confirm}
          />
        )}
        {!isReady && (
          <img
            className="absolute top-1 right-1 w-4 z-10"
            src={SUNNYSIDE.icons.cancel}
          />
        )}
        <div
          className={!isReady ? "cursor-pointer" : ""}
          onClick={!isReady ? () => setShowConfirm(true) : undefined}
        >
          <Box image={ITEM_DETAILS[item.name].image} />
        </div>
      </div>
      <ModalOverlay
        show={showConfirm}
        onBackdropClick={() => setShowConfirm(false)}
      >
        <Panel>
          <p className="p-1.5 mb-1.5">
            {t("recipes.confirmCancel", { recipe: item.name })}
          </p>
          <div className="flex space-x-1 justify-end">
            <Button onClick={() => setShowConfirm(false)}>{t("cancel")}</Button>
            <Button
              onClick={() => {
                setShowConfirm(false);
                handleCancel();
              }}
            >
              {t("confirm")}
            </Button>
          </div>
        </Panel>
      </ModalOverlay>
    </>
  );
};
