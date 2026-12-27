import React, { useContext } from "react";
import { useSelector } from "@xstate/react";
import { Modal } from "components/ui/Modal";
import { Panel } from "components/ui/Panel";
import { acknowledgeIntroduction } from "features/announcements/announcementsStorage";
import { Context } from "features/game/GameProvider";

import { SpeakingText } from "features/game/components/SpeakingModal";
import { NPC_WEARABLES } from "lib/npcs";
import { gameAnalytics } from "lib/gameAnalytics";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Label } from "components/ui/Label";
import type { MachineState } from "features/game/lib/gameMachine";

const _gameMachineState = (state: MachineState) => state;

export const Introduction: React.FC = () => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);

  return (
    <Modal show={gameState.matches("introduction")}>
      <Panel bumpkinParts={NPC_WEARABLES["pumpkin' pete"]}>
        <div className="h-32 flex flex-col ">
          <Label type={"default"}>{`Pumpkin' Pete`}</Label>
          {/* <Content /> */}
          <SpeakingText
            onClose={() => {
              acknowledgeIntroduction();
              gameService.send({ type: "ACKNOWLEDGE" });

              gameAnalytics.trackMilestone({
                event: "Tutorial:Intro:Completed",
              });
            }}
            message={[
              {
                text: t("pete.intro.one"),
              },
              {
                text: t("pete.intro.two"),
              },
              {
                text: t("pete.intro.axes"),
              },
            ]}
          />
        </div>
      </Panel>
    </Modal>
  );
};
