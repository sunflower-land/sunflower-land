import React, { useState } from "react";

import { ColorPanel } from "components/ui/Panel";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { SUNNYSIDE } from "assets/sunnyside";

import { YEAR_IN_REVIEW_YEAR } from "../actions/getYearInReview";
import { useYearInReviewSeen } from "../lib/yearInReviewSeen";
import { useYearInReviewAccess } from "../lib/useYearInReviewAccess";
import { YearInReviewModal } from "./YearInReviewModal";

/**
 * Panel beneath the mailbox modal that reopens the Year in Review, once the
 * player has been offered it on load.
 */
export const YearInReviewWidget: React.FC = () => {
  const { t } = useAppTranslation();

  const hasAccess = useYearInReviewAccess();
  const hasSeen = useYearInReviewSeen();
  const [showStats, setShowStats] = useState(false);

  if (!hasAccess || !hasSeen) return null;

  return (
    <>
      <ColorPanel
        type="default"
        onClick={() => setShowStats(true)}
        className="mt-1 flex items-center p-1 py-2 cursor-pointer hover:brightness-95"
      >
        <img
          src={SUNNYSIDE.icons.heart}
          className="mr-3 ml-1"
          style={{ width: `${PIXEL_SCALE * 11}px` }}
        />
        <div>
          <p className="text-xs">
            {t("yearInReview.widget.title", { year: YEAR_IN_REVIEW_YEAR })}
          </p>
          <p className="text-xxs underline">
            {t("yearInReview.widget.button")}
          </p>
        </div>
      </ColorPanel>

      <YearInReviewModal show={showStats} onClose={() => setShowStats(false)} />
    </>
  );
};
