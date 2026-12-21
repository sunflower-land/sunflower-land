import React from "react";

import { Label } from "components/ui/Label";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { TerrariumCabinet } from "./TerrariumCabinet";
import { MOCK_CAPACITY, MOCK_DRAGONLINGS } from "./lib/mockTerrarium";

interface Props {
  onClose: () => void;
}

export const TerrariumModal: React.FC<Props> = ({ onClose }) => {
  const { t } = useAppTranslation();

  const capacity = MOCK_CAPACITY;
  const used = MOCK_DRAGONLINGS.length;
  const hatched = MOCK_DRAGONLINGS.filter(
    ({ status }) => status === "hatched",
  ).sort((a, b) => (a.hatchedAt ?? 0) - (b.hatchedAt ?? 0));

  return (
    <CloseButtonPanel title={t("building.terrarium")} onClose={onClose}>
      <div className="flex flex-col items-center gap-2 pb-1">
        <div className="flex flex-wrap justify-center gap-2">
          <Label type="default">
            {t("terrarium.spaceUsed", { used, capacity })}
          </Label>
          <Label type="default">
            {t("terrarium.spaceFree", { free: capacity - used })}
          </Label>
        </div>
        <TerrariumCabinet dragonlings={hatched} openCells={capacity} />
      </div>
    </CloseButtonPanel>
  );
};
