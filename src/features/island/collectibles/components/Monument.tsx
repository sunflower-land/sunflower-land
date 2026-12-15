import React from "react";
import { Panel } from "components/ui/Panel";
import { Button } from "components/ui/Button";
import { ITEM_DETAILS } from "features/game/types/images";
import { Label } from "components/ui/Label";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import {
  type MonumentName,
  REQUIRED_CHEERS,
} from "features/game/types/monuments";
import { COLLECTIBLE_BUFF_LABELS } from "features/game/types/collectibleItemBuffs";
import type { GameState } from "features/game/types/game";

export const ProjectModal: React.FC<{
  project: MonumentName;
  onClose: () => void;
  cheers: number;
  state: GameState;
}> = ({ project, onClose, cheers, state }) => {
  const { t } = useAppTranslation();

  const isProjectComplete = cheers >= REQUIRED_CHEERS[project];
  const boostLabel = COLLECTIBLE_BUFF_LABELS[project]?.(state);

  return (
    <Panel>
      <div className="flex justify-between sm:flex-row flex-col space-y-1">
        <Label
          type="default"
          icon={ITEM_DETAILS[project].image}
          className="ml-1"
        >
          {t("completed.monument")}
        </Label>
      </div>

      <div className="flex flex-col gap-1 text-xs p-2">
        <span>
          {isProjectComplete &&
            t("monument.completed", {
              project,
            })}
          {!isProjectComplete &&
            t("project.incomplete", {
              project,
              cheers,
              requiredCheers: REQUIRED_CHEERS[project],
              remaining: REQUIRED_CHEERS[project] - cheers,
            })}
        </span>
      </div>

      {isProjectComplete && boostLabel && (
        <div className="flex flex-col gap-1 mb-1 ml-2 items-start">
          {boostLabel.map(
            (
              { labelType, boostTypeIcon, boostedItemIcon, shortDescription },
              index,
            ) => (
              <Label
                key={index}
                type={labelType}
                icon={boostTypeIcon}
                secondaryIcon={boostedItemIcon}
              >
                {shortDescription}
              </Label>
            ),
          )}
        </div>
      )}

      <Button onClick={onClose}>{t("close")}</Button>
    </Panel>
  );
};
