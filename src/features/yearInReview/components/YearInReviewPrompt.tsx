import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";

import { Modal } from "components/ui/Modal";
import { Button } from "components/ui/Button";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { SUNNYSIDE } from "assets/sunnyside";

import { YEAR_IN_REVIEW_YEAR } from "../actions/getYearInReview";
import {
  markYearInReviewSeen,
  useYearInReviewSeen,
} from "../lib/yearInReviewSeen";
import { useYearInReviewAccess } from "../lib/useYearInReviewAccess";
import { YearInReviewModal } from "./YearInReviewModal";

// Only once the load-time popups (mail, daily reward, ...) have all finished
const _isPlaying = (state: MachineState) => state.matches("playing");

/**
 * Asks the player once (per device) whether they want to see their Year in
 * Review. Afterwards it lives on as a widget under the mailbox.
 */
export const YearInReviewPrompt: React.FC = () => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();

  const isPlaying = useSelector(gameService, _isPlaying);
  const hasAccess = useYearInReviewAccess();
  const hasSeen = useYearInReviewSeen();

  const [showStats, setShowStats] = useState(false);

  if (!hasAccess) return null;

  const showPrompt = isPlaying && !hasSeen;

  return (
    <>
      <Modal show={showPrompt} onHide={markYearInReviewSeen}>
        <CloseButtonPanel
          title={t("yearInReview.title", { year: YEAR_IN_REVIEW_YEAR })}
          onClose={markYearInReviewSeen}
        >
          <div className="flex flex-col items-center text-center p-2 gap-3">
            <img
              src={SUNNYSIDE.icons.heart}
              style={{ width: `${PIXEL_SCALE * 13}px` }}
            />
            <p className="text-xs">
              {t("yearInReview.prompt.description", {
                year: YEAR_IN_REVIEW_YEAR,
              })}
            </p>
          </div>
          <div className="flex gap-1">
            <Button variant="secondary" onClick={markYearInReviewSeen}>
              {t("yearInReview.prompt.notNow")}
            </Button>
            <Button
              onClick={() => {
                markYearInReviewSeen();
                setShowStats(true);
              }}
            >
              {t("yearInReview.prompt.show")}
            </Button>
          </div>
        </CloseButtonPanel>
      </Modal>

      <YearInReviewModal show={showStats} onClose={() => setShowStats(false)} />
    </>
  );
};
