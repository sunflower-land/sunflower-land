import React, { useEffect, useState } from "react";

import { InnerPanel } from "components/ui/Panel";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { getBuildingBumpkinLevelRequired } from "features/game/expansion/lib/buildingRequirements";
import { BUILDINGS_DIMENSIONS } from "features/game/types/buildings";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { GameBridge, HoveredEntity } from "../bridge/GameBridge";
import { useWorldAnchor } from "../bridge/useWorldAnchor";

/**
 * [BuildingImageWrapper.tsx] hovering a building the Bumpkin's level can't
 * use yet shows "Bumpkin level N required." 14px above it. Phaser detects
 * the hover [BuildingRenderer.onBuildingHover]; this draws the DOM panel,
 * zoom-scaled with the building as the DOM board scaled it.
 */
const LockedTooltip: React.FC<{
  anchorId: string;
  name: Extract<HoveredEntity, { type: "buildingLocked" }>["name"];
}> = ({ anchorId, name }) => {
  const { t } = useAppTranslation();
  const rect = useWorldAnchor(anchorId);
  if (!rect?.visible) return null;

  const boxCss = BUILDINGS_DIMENSIONS[name].width * 16 * PIXEL_SCALE;
  const { level } = getBuildingBumpkinLevelRequired(name);

  return (
    <div
      className="absolute pointer-events-none"
      style={{
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: 0,
        height: 0,
        transform: `scale(${rect.width / boxCss})`,
        transformOrigin: "0 0",
      }}
    >
      <div className="relative" style={{ width: `${boxCss}px` }}>
        <div
          className="flex justify-center absolute w-full pointer-events-none"
          style={{ top: `${PIXEL_SCALE * -14}px` }}
        >
          <InnerPanel className="absolute whitespace-nowrap w-fit z-50">
            <div className="text-xs mx-1 p-1">
              <span>
                {t("bumpkin.level")} {level} {t("required")}
                {"."}
              </span>
            </div>
          </InnerPanel>
        </div>
      </div>
    </div>
  );
};

export const BuildingLockedHoverUI: React.FC<{ bridge: GameBridge }> = ({
  bridge,
}) => {
  const [hovered, setHovered] = useState<HoveredEntity>(bridge.hover.get());
  useEffect(() => bridge.hover.subscribe(setHovered), [bridge]);

  if (hovered?.type !== "buildingLocked") return null;
  return (
    <LockedTooltip
      key={hovered.anchorId}
      anchorId={hovered.anchorId}
      name={hovered.name}
    />
  );
};
