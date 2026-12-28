import React from "react";

import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import { SquareIcon } from "components/ui/SquareIcon";
import { getFishProcessingRequirements } from "features/game/types/fishProcessing";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import type { ProcessedResource } from "features/game/types/processedFood";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys, getObjectEntries } from "lib/object";
import { formatNumber } from "lib/utils/formatNumber";
import { SEASON_ICONS } from "../market/SeasonalSeeds";

export const SeasonalFishRecipes: React.FC<{ item: ProcessedResource }> = ({
  item,
}) => {
  const { t } = useAppTranslation();

  return (
    <div className="p-1">
      <h2 className="text-sm mb-1">{getTranslatedItemName(item)}</h2>
      <div className="grid gap-1 sm:grid-cols-2">
        {getKeys(SEASON_ICONS).map((season) => (
          <InnerPanel key={season}>
            <Label type="default" icon={SEASON_ICONS[season]}>
              {t(`season.${season}`)}
            </Label>
            <ul className="flex flex-col gap-1 p-1">
              {getObjectEntries(
                getFishProcessingRequirements({ item, season }),
              ).map(([ingredient, amount]) => (
                <li
                  key={ingredient}
                  className="flex items-center gap-1 text-xs"
                >
                  <SquareIcon
                    icon={ITEM_DETAILS[ingredient].image}
                    width={8}
                    className="shrink-0"
                  />
                  <span>{formatNumber(amount)}</span>
                  <span>{getTranslatedItemName(ingredient)}</span>
                </li>
              ))}
            </ul>
          </InnerPanel>
        ))}
      </div>
    </div>
  );
};
