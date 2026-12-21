import React from "react";

import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { secondsToString } from "lib/utils/time";

/** Counts down to when something on the Archive Island refreshes. */
export const RefreshLabel: React.FC<{ seconds: number }> = ({ seconds }) => {
  const { t } = useAppTranslation();

  return (
    <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
      {t("archive.refreshes", {
        time: secondsToString(seconds, {
          length: "medium",
          removeTrailingZeros: true,
        }),
      })}
    </Label>
  );
};
