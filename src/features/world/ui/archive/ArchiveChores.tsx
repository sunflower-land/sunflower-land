import React, { useContext } from "react";

import { SUNNYSIDE } from "assets/sunnyside";
import deliveryIcon from "assets/icons/delivery.webp";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { ResizableBar } from "components/ui/ProgressBar";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { SquareIcon } from "components/ui/SquareIcon";
import { Context } from "features/game/GameProvider";
import {
  getArchiveChoreProgress,
  getArchiveChores,
  type ArchiveChoreName,
} from "features/game/types/archive";
import type { GameState } from "features/game/types/game";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { secondsTillReset } from "lib/utils/time";
import { RefreshLabel } from "./RefreshLabel";

const CHORE_LABELS: Record<
  ArchiveChoreName,
  { icon: string; description: TranslationKeys }
> = {
  ARCHIVE_CAST_3: {
    icon: SUNNYSIDE.tools.fishing_rod,
    description: "archive.chore.cast",
  },
  ARCHIVE_CAST_5: {
    icon: SUNNYSIDE.tools.fishing_rod,
    description: "archive.chore.cast",
  },
  ARCHIVE_CATCH_KINDS_2: {
    icon: SUNNYSIDE.icons.fish,
    description: "archive.chore.catchKinds",
  },
  ARCHIVE_DELIVER_1: {
    icon: deliveryIcon,
    description: "archive.chore.deliver",
  },
};

export const ArchiveChores: React.FC<{ state: GameState }> = ({ state }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const now = useNow({ live: true });

  return (
    <>
      <div className="px-1">
        <RefreshLabel seconds={secondsTillReset(now)} />
      </div>
      {getArchiveChores(now).map((chore) => {
        const isCompleted = !!state.archive?.choresCompletedAt?.[chore.id];
        const progress = Math.min(
          getArchiveChoreProgress({ chore, game: state, now }),
          chore.requirement,
        );
        const { icon, description } = CHORE_LABELS[chore.name];

        return (
          <div key={chore.id} className="p-1">
            <div className="flex items-center gap-2">
              <SquareIcon icon={icon} width={12} />
              <div className="flex-1">
                <p className="text-xs mb-1">
                  {t(description, { count: chore.requirement })}
                </p>
                <div className="flex items-center gap-1">
                  <ResizableBar
                    percentage={(progress / chore.requirement) * 100}
                    type="progress"
                    outerDimensions={{ width: 30, height: 7 }}
                  />
                  <span className="text-xxs">
                    {`${progress}/${chore.requirement}`}
                  </span>
                </div>
              </div>
              {isCompleted ? (
                <Label type="success" icon={SUNNYSIDE.icons.confirm}>
                  {t("completed")}
                </Label>
              ) : (
                <RequirementLabel
                  type="sellForItem"
                  item="Archive Ticket"
                  requirement={chore.tickets}
                />
              )}
            </div>
            {!isCompleted && progress >= chore.requirement && (
              <Button
                className="mt-1"
                onClick={() =>
                  gameService.send({
                    type: "archiveChore.completed",
                    id: chore.id,
                  })
                }
              >
                {t("chores.complete")}
              </Button>
            )}
          </div>
        );
      })}
    </>
  );
};
