import React from "react";

import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Panel } from "components/ui/Panel";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { NPC_WEARABLES } from "lib/npcs";
import { InlineDialogue } from "./TypingMessage";
import { mayorGuideManager } from "./npcs/mayorGuide";

/**
 * The Mayor offering to walk the player to Bailey, who has their free weather
 * item. Built like the panel he uses for a new player's first delivery.
 */
export const FindBailey: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useAppTranslation();

  return (
    <Panel bumpkinParts={NPC_WEARABLES.mayor}>
      <div className="flex flex-col justify-between">
        <div className="p-1">
          <Label type="default" className="mb-1">
            {t("weather.starter.findBailey")}
          </Label>
          <InlineDialogue message={t("weather.starter.mayorToBailey")} />
          <div className="relative mt-2 mb-2 mr-0.5 -ml-1">
            <NPCIcon parts={NPC_WEARABLES.bailey} />
          </div>
        </div>
        <div className="flex gap-1">
          <Button onClick={onClose}>{t("no.thanks")}</Button>
          <Button
            onClick={() => {
              onClose();
              mayorGuideManager.request("bailey");
            }}
          >
            {t("weather.starter.leadTheWay")}
          </Button>
        </div>
      </div>
    </Panel>
  );
};
