import React from "react";
import Decimal from "decimal.js-light";

import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { SquareIcon } from "components/ui/SquareIcon";
import { getFishProcessingRequirements } from "features/game/types/fishProcessing";
import type { Inventory, TemperateSeasonName } from "features/game/types/game";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import type { ProcessedResource } from "features/game/types/processedFood";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys, getObjectEntries } from "lib/object";
import { SEASON_ICONS } from "../market/SeasonalSeeds";

const ZERO = new Decimal(0);
const SEASONS = getKeys(SEASON_ICONS);

export const SeasonalFishRecipes: React.FC<{
  item: ProcessedResource;
  inventory: Inventory;
  currentSeason: TemperateSeasonName;
}> = ({ item, inventory, currentSeason }) => {
  const { t } = useAppTranslation();
  const currentSeasonIndex = SEASONS.indexOf(currentSeason);
  const orderedSeasons = [
    ...SEASONS.slice(currentSeasonIndex),
    ...SEASONS.slice(0, currentSeasonIndex),
  ];

  return (
    <InnerPanel className="grid gap-1 min-[360px]:grid-cols-2">
      {orderedSeasons.map((season) => (
        <div key={season} className="p-1">
          <div className="flex flex-wrap items-center gap-1">
            <Label type="default" icon={SEASON_ICONS[season]}>
              {t(`season.${season}`)}
            </Label>
            {season === currentSeason && (
              <Label type="success">{t("lavaPit.guide.current")}</Label>
            )}
          </div>
          <ul className="flex flex-col gap-1 py-1">
            {getObjectEntries(
              getFishProcessingRequirements({ item, season }),
            ).map(([ingredient, amount]) => (
              <li key={ingredient} className="flex items-center gap-1 text-xs">
                <SquareIcon
                  icon={ITEM_DETAILS[ingredient].image}
                  width={7}
                  className="shrink-0"
                />
                <span className="min-w-0 flex-1 break-words">
                  {getTranslatedItemName(ingredient)}
                </span>
                <RequirementLabel
                  type="item"
                  item={ingredient}
                  balance={inventory[ingredient] ?? ZERO}
                  requirement={amount ?? ZERO}
                  className="shrink-0"
                  hideIcon
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </InnerPanel>
  );
};
