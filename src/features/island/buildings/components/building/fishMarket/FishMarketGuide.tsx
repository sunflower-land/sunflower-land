import React from "react";
import Decimal from "decimal.js-light";

import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { SquareIcon } from "components/ui/SquareIcon";
import {
  FISH_PROCESSING_TIME_SECONDS,
  getFishProcessingRequirements,
} from "features/game/types/fishProcessing";
import type { Inventory, TemperateSeasonName } from "features/game/types/game";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import { NoticeboardItems } from "features/world/ui/kingdom/KingdomNoticeboard";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys } from "lib/object";
import { SEASON_ICONS } from "../market/SeasonalSeeds";

const SEASONS: TemperateSeasonName[] = ["spring", "summer", "autumn", "winter"];
const PROCESSED_ITEMS = getKeys(FISH_PROCESSING_TIME_SECONDS);
const EMPTY_BALANCE = new Decimal(0);

interface Props {
  currentSeason: TemperateSeasonName;
  inventory: Inventory;
}

export const FishMarketGuide: React.FC<Props> = ({
  currentSeason,
  inventory,
}) => {
  const { t } = useAppTranslation();

  return (
    <div
      className="flex flex-col gap-1 max-h-[min(500px,75vh)] overflow-y-auto scrollable pr-0.5"
      tabIndex={0}
      role="region"
      aria-label={t("guide")}
    >
      <InnerPanel className="flex flex-col gap-1">
        <Label
          type="default"
          icon={SUNNYSIDE.icons.fish}
          className="ml-1.5 mt-1"
        >
          {t("fishMarket.guide.howItWorks")}
        </Label>
        <NoticeboardItems
          items={[
            {
              text: t("fishMarket.guide.process"),
              icon: SUNNYSIDE.icons.fish,
            },
            {
              text: t("fishMarket.guide.collect"),
              icon: SUNNYSIDE.icons.stopwatch,
            },
            {
              text: t("fishMarket.guide.seasons"),
              icon: SEASON_ICONS[currentSeason],
            },
          ]}
        />
      </InnerPanel>

      <InnerPanel className="flex flex-col gap-2">
        <Label
          type="default"
          icon={SUNNYSIDE.icons.basket}
          className="ml-1.5 mt-1"
        >
          {t("fishMarket.guide.recipes")}
        </Label>
        {SEASONS.map((season) => (
          <section key={season} className="flex flex-col gap-2 p-1">
            <div className="flex flex-wrap items-center gap-1">
              <Label type="default" icon={SEASON_ICONS[season]}>
                {t(`season.${season}`)}
              </Label>
              {season === currentSeason && (
                <Label type="success">{t("fishMarket.guide.current")}</Label>
              )}
            </div>

            {PROCESSED_ITEMS.map((item) => {
              const requirements = getFishProcessingRequirements({
                item,
                season,
              });

              return (
                <div key={item} className="flex flex-col gap-0.5 px-1">
                  <h3 className="flex items-center gap-1 text-sm">
                    <SquareIcon icon={ITEM_DETAILS[item].image} width={7} />
                    {getTranslatedItemName(item)}
                  </h3>
                  <div className="pl-2">
                    {getKeys(requirements).map((ingredient) => (
                      <RequirementLabel
                        key={ingredient}
                        type="item"
                        item={ingredient}
                        balance={inventory[ingredient] ?? EMPTY_BALANCE}
                        requirement={requirements[ingredient] ?? EMPTY_BALANCE}
                        showLabel
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </InnerPanel>
    </div>
  );
};
