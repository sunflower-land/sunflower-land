import { SUNNYSIDE } from "assets/sunnyside";
import { Modal } from "components/ui/Modal";
import { OuterPanel } from "components/ui/Panel";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { NPC_WEARABLES } from "lib/npcs";
import React, { useContext } from "react";
import { LandscapingDecorations } from "./LandscapingDecorations";
import { BuyBiomes } from "./BuyBiomes";
import { BuyPaint } from "./BuyPaint";
import { ITEM_DETAILS } from "features/game/types/images";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { hasFeatureAccess } from "lib/flags";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

const _islandType = (state: MachineState) => state.context.state.island.type;
const _canBuyPaint = (state: MachineState) =>
  hasFeatureAccess(state.context.state, "PAINT");

export type DecorationsShopTab = "landscaping" | "biomes" | "paint";

interface Props {
  show: boolean;
  onHide: () => void;
  tab: DecorationsShopTab;
  onTabChange: React.Dispatch<React.SetStateAction<DecorationsShopTab>>;
  onPaintBought: () => void;
}

export const CraftDecorationsModal: React.FC<Props> = ({
  show,
  onHide,
  tab,
  onTabChange,
  onPaintBought,
}) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const islandType = useSelector(gameService, _islandType);
  const canBuyPaint = useSelector(gameService, _canBuyPaint);

  return (
    <Modal show={show} onHide={onHide} size="lg">
      <CloseButtonPanel
        currentTab={tab}
        setCurrentTab={onTabChange}
        tabs={[
          {
            id: "landscaping",
            icon: SUNNYSIDE.decorations.bush,
            name: "Landscaping",
          },
          ...(islandType !== "basic"
            ? [
                {
                  id: "biomes" as DecorationsShopTab,
                  icon: ITEM_DETAILS["Basic Biome"].image,
                  name: "Biomes",
                },
              ]
            : []),
          ...(canBuyPaint
            ? [
                {
                  id: "paint" as DecorationsShopTab,
                  icon: ITEM_DETAILS["Red Paint"].image,
                  name: t("landscape.paint"),
                },
              ]
            : []),
        ]}
        onClose={onHide}
        bumpkinParts={NPC_WEARABLES.grimtooth}
        container={OuterPanel}
      >
        {tab === "landscaping" && <LandscapingDecorations onClose={onHide} />}
        {tab === "biomes" && <BuyBiomes onClose={onHide} />}
        {tab === "paint" && canBuyPaint && (
          <BuyPaint onBought={onPaintBought} />
        )}
      </CloseButtonPanel>
    </Modal>
  );
};
