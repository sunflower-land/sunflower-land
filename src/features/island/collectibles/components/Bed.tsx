import React from "react";
import { Button } from "components/ui/Button";
import { Loading } from "features/auth/components";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { BedName } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { NaturalImage } from "components/ui/NaturalImage";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import type { Equipped } from "features/game/types/bumpkin";

export const BED_WIDTH: Record<BedName, number> = {
  "Basic Bed": 16,
  "Fisher Bed": 22,
  "Floral Bed": 16,
  "Sturdy Bed": 18,
  "Desert Bed": 16,
  "Cow Bed": 22,
  "Pirate Bed": 16,
  "Royal Bed": 16,
  "Pearl Bed": 26,
  "Double Bed": 24,
  "Messy Bed": 17,
  "Salt Crystal Bed": 18,
  "Cloud Bed": 18,
  "Spooky Bed": 18,
};

export const BED_HEIGHT: Record<BedName, number> = {
  "Basic Bed": 20,
  "Fisher Bed": 38,
  "Floral Bed": 22,
  "Sturdy Bed": 20,
  "Desert Bed": 26,
  "Cow Bed": 22,
  "Pirate Bed": 34,
  "Royal Bed": 22,
  "Pearl Bed": 30,
  "Double Bed": 18,
  "Messy Bed": 20,
  "Salt Crystal Bed": 28,
  "Cloud Bed": 27,
  "Spooky Bed": 30,
};

type BedContentProps = {
  name: BedName;
  handleContinue: () => void;
  unlockingFarmhand: boolean;
  unlockingFarmhandSuccess: boolean;
  unlockFarmhand: () => void;
  latestFarmhand: Equipped | undefined;
};

export const BedContent: React.FC<BedContentProps> = ({
  name,
  handleContinue,
  unlockingFarmhand,
  unlockingFarmhandSuccess,
  unlockFarmhand,
  latestFarmhand,
}) => {
  const { t } = useAppTranslation();

  if (unlockingFarmhand) {
    return <Loading text={t("unlock.farmhandRevealing")} />;
  }
  if (unlockingFarmhandSuccess) {
    return (
      <>
        <div className="flex flex-col items-center p-1 mb-1">
          <p className="mb-2 text-sm text-center">
            {t("unlock.farmhandSuccess")}
          </p>
          {latestFarmhand && (
            <NPCIcon parts={latestFarmhand} width={PIXEL_SCALE * 18} />
          )}
        </div>
        <Button onClick={handleContinue}>{t("continue")}</Button>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col items-center gap-2 p-1">
        <NaturalImage
          src={ITEM_DETAILS[name].image}
          alt={name}
          maxWidth={BED_WIDTH[name]}
        />
        <p className="mb-2 text-xx">
          {t("description.unlockFarmhand", { name })}
        </p>
      </div>
      <Button onClick={unlockFarmhand}>{t("unlock.farmhand")}</Button>
    </>
  );
};
