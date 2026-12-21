import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";

import choresIcon from "assets/icons/chores.webp";
import shopIcon from "assets/icons/shop.png";
import deliveryIcon from "assets/icons/delivery.webp";
import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { ART_MODE } from "features/auth/lib/authMachine";
import { Context } from "features/game/GameProvider";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import type { MachineState } from "features/game/lib/gameMachine";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { NPC_WEARABLES } from "lib/npcs";
import { ArchiveChores } from "./ArchiveChores";
import { ArchiveShop } from "./ArchiveShop";
import { ArchiveOrders } from "./ArchiveOrders";
import { PrototypeTools } from "./PrototypeTools";

const _state = (state: MachineState) => state.context.state;

type Tab = "delivery" | "shop" | "chores" | "prototype";

export const Archie: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  const { t } = useAppTranslation();
  const [tab, setTab] = useState<Tab>("shop");

  return (
    <CloseButtonPanel<Tab>
      onClose={onClose}
      bumpkinParts={NPC_WEARABLES.archie}
      container={OuterPanel}
      currentTab={tab}
      setCurrentTab={setTab}
      tabs={[
        { id: "shop", icon: shopIcon, name: t("archive.npc.shop") },
        { id: "delivery", icon: deliveryIcon, name: t("delivery") },
        { id: "chores", icon: choresIcon, name: t("archive.npc.chores") },
        ...(ART_MODE
          ? [
              {
                id: "prototype" as const,
                icon: SUNNYSIDE.icons.search,
                name: "Test",
              },
            ]
          : []),
      ]}
    >
      {tab === "delivery" && (
        <InnerPanel>
          <p className="text-xs p-1 mb-1">{t("archive.npc.intro")}</p>
          <Label type="default" className="ml-1">
            {t("archive.npc.order")}
          </Label>
          <ArchiveOrders state={state} canDeliver />
        </InnerPanel>
      )}
      {tab === "shop" && <ArchiveShop />}
      {tab === "chores" && (
        <InnerPanel>
          <p className="text-xs p-1">{t("archive.chores.description")}</p>
          <ArchiveChores state={state} />
        </InnerPanel>
      )}
      {tab === "prototype" && <PrototypeTools state={state} />}
    </CloseButtonPanel>
  );
};
