import React, { useState } from "react";
import type { Equipped } from "features/game/types/bumpkin";
import { SUNNYSIDE } from "assets/sunnyside";
import { CROP_LIFECYCLE } from "features/island/plots/lib/plant";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import type { ConversationName } from "features/game/types/announcements";
import { NPC_WEARABLES } from "lib/npcs";
import { OuterPanel } from "components/ui/Panel";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { SeasonalSeeds } from "./SeasonalSeeds";
import { SeasonalCrops } from "./SeasonalCrops";
import book from "assets/icons/tier1_book.webp";
import { CropGuide } from "./CropGuide";
import { LegendaryEggShop } from "./LegendaryEggShop";
import { EGG_TIER_DETAILS } from "features/game/types/eggTierDetails";
import { testnetFeatureFlag } from "lib/flags";

interface Props {
  onClose: () => void;
  conversation?: ConversationName;
  hasSoldBefore?: boolean;
  showBuyHelper?: boolean;
  showBuyTabHelper?: boolean;
  cropShortage?: boolean;
}

export const ShopItems: React.FC<Props> = ({
  onClose,
  hasSoldBefore,
  showBuyHelper,
  showBuyTabHelper,
}) => {
  type Tab = "buy" | "sell" | "guide" | "eggs";
  const [tab, setTab] = useState<Tab>("buy");
  const { t } = useAppTranslation();
  const bumpkinParts: Partial<Equipped> = NPC_WEARABLES.betty;

  return (
    <CloseButtonPanel
      bumpkinParts={bumpkinParts}
      tabs={[
        {
          id: "buy",
          icon: SUNNYSIDE.icons.seeds,
          name: t("buy"),
          unread: showBuyHelper,
          helper: showBuyTabHelper,
        },
        {
          id: "sell",
          icon: CROP_LIFECYCLE["Basic Biome"].Sunflower.crop,
          name: t("sell"),
          unread: !hasSoldBefore,
        },
        {
          id: "guide",
          icon: book,
          name: t("guide"),
        },
        ...(testnetFeatureFlag()
          ? [
              {
                id: "eggs" as const,
                icon: EGG_TIER_DETAILS["Legendary Dragon Egg"].image,
                name: t("legendaryEgg.tab"),
              },
            ]
          : []),
      ]}
      currentTab={tab}
      setCurrentTab={setTab}
      onClose={onClose}
      container={OuterPanel}
    >
      {tab === "buy" && <SeasonalSeeds />}
      {tab === "sell" && <SeasonalCrops />}
      {tab === "guide" && <CropGuide />}
      {tab === "eggs" && <LegendaryEggShop />}
    </CloseButtonPanel>
  );
};
