import React from "react";

import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { getWearableImage } from "features/game/lib/getWearableImage";
import { NEW_YEAR_TIARA } from "features/world/lib/newYearGift";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { NPC_WEARABLES } from "lib/npcs";

/** Tells players arriving in the plaza how to get their New Year tiara. */
export const NewYearTiaraNotice: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { t } = useAppTranslation();

  return (
    <CloseButtonPanel
      onClose={onClose}
      bumpkinParts={NPC_WEARABLES["new year pete"]}
    >
      <div className="p-1">
        <Label type="vibrant">{t("newYear.tiara.title")}</Label>
        <div className="flex items-center gap-2 my-2">
          <img
            src={getWearableImage(NEW_YEAR_TIARA)}
            alt={t("bonus.2027-tiara-wave.name")}
            className="flex-shrink-0"
            style={{ width: `${PIXEL_SCALE * 24}px` }}
          />
          <p className="text-sm">{t("newYear.tiara.howTo")}</p>
        </div>
      </div>
      <Button onClick={onClose}>{t("gotIt")}</Button>
    </CloseButtonPanel>
  );
};
