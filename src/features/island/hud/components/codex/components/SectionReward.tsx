import React, { useContext } from "react";

import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Context } from "features/game/GameProvider";
import { getCodexSectionProgress } from "features/game/lib/codexRegistration";
import {
  getCodexSectionReward,
  type CodexSection,
} from "features/game/types/codexSections";
import type { GameState } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys } from "lib/object";

/** What completing a Codex section pays, and the button to claim it. */
export const SectionReward: React.FC<{
  section: CodexSection;
  state: GameState;
}> = ({ section, state }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);

  const reward = getCodexSectionReward(section);
  const { isComplete } = getCodexSectionProgress(state, section);
  const isClaimed = !!state.codex?.claimed?.[section];

  return (
    <div className="flex flex-col gap-1 p-1">
      <span className="text-xs">{t("codex.section.reward")}</span>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 ml-1">
        {getKeys(reward).map((name) => (
          <Label key={name} type="warning" icon={ITEM_DETAILS[name].image}>
            {`${reward[name]} ${ITEM_DETAILS[name].translatedName ?? name}`}
          </Label>
        ))}
      </div>
      {isClaimed && <Label type="success">{t("codex.section.claimed")}</Label>}
      {isComplete && !isClaimed && (
        <Button
          onClick={() =>
            gameService.send({ type: "codexSection.claimed", section })
          }
        >
          {t("codex.section.claim")}
        </Button>
      )}
    </div>
  );
};
