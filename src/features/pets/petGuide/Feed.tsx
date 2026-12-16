import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { NoticeboardItems } from "features/world/ui/kingdom/KingdomNoticeboard";
import React from "react";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useTimeBasedFeatureAccess } from "lib/utils/hooks/useTimeBasedFeatureAccess";
import { PET_REQUEST_FOOD_XP } from "features/game/types/pets";

const xpRange = (xpByFood: Record<string, number>) => {
  const values = Object.values(xpByFood);
  return { min: Math.min(...values), max: Math.max(...values) };
};

const EASY_XP = xpRange(PET_REQUEST_FOOD_XP.easy);
const MEDIUM_XP = xpRange(PET_REQUEST_FOOD_XP.medium);
const HARD_XP = xpRange(PET_REQUEST_FOOD_XP.hard);

export const Feed: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { t } = useAppTranslation();
  const hasPetFoodRebalance = useTimeBasedFeatureAccess("PET_FOOD_REBALANCE");

  return (
    <InnerPanel className="relative overflow-y-auto max-h-[400px] scrollable">
      <div className="flex items-center gap-2">
        <img
          src={SUNNYSIDE.icons.arrow_left}
          onClick={onBack}
          style={{
            width: `${PIXEL_SCALE * 11}px`,
            cursor: "pointer",
          }}
        />
        <Label type="default">{t("petGuide.feed.title")}</Label>
      </div>
      <NoticeboardItems
        items={[
          {
            text: t("petGuide.feed.description"),
            icon: SUNNYSIDE.icons.expression_confused,
          },
          ...(hasPetFoodRebalance
            ? [
                {
                  text: t("petGuide.feed.description.cookable"),
                  icon: SUNNYSIDE.icons.expression_confused,
                },
                {
                  text: t("petGuide.feed.description2.perFood", {
                    easyMin: EASY_XP.min,
                    easyMax: EASY_XP.max,
                    mediumMin: MEDIUM_XP.min,
                    mediumMax: MEDIUM_XP.max,
                    hardMin: HARD_XP.min,
                    hardMax: HARD_XP.max,
                  }),
                  icon: SUNNYSIDE.icons.lightning,
                },
              ]
            : [
                {
                  text: t("petGuide.feed.description2"),
                  icon: SUNNYSIDE.icons.lightning,
                },
              ]),
          {
            text: t("petGuide.feed.description3"),
            icon: SUNNYSIDE.icons.stopwatch,
          },
          {
            text: t("petGuide.feed.description4"),
            icon: SUNNYSIDE.icons.timer,
          },
        ]}
      />
    </InnerPanel>
  );
};
