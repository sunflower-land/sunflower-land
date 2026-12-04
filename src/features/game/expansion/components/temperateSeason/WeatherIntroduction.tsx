import React, { useState } from "react";

import { SpeakingModal } from "features/game/components/SpeakingModal";
import { NPC_WEARABLES } from "lib/npcs";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { setHasReadTemperateSeasonTutorial } from "features/game/lib/temperateSeason";
import { useNow } from "lib/utils/hooks/useNow";
import { PRE_ACTION_TICK_MS } from "features/game/lib/timerDisplay";
import { WeatherForecast } from "./WeatherForecast";

interface Props {
  onClose: () => void;
  /** Replaces the forecast step, for callers that show the week themselves. */
  onAcknowledge?: () => void;
}

/**
 * Bailey's weather intro for players new to the spring island, then this
 * week's forecast. Replaces Pete's seasons intro while weather is on.
 */
export const WeatherIntroduction: React.FC<Props> = ({
  onClose,
  onAcknowledge,
}) => {
  const { t } = useAppTranslation();
  const [showForecast, setShowForecast] = useState(false);
  const now = useNow({ live: showForecast, intervalMs: PRE_ACTION_TICK_MS });

  if (showForecast) {
    return <WeatherForecast now={now} />;
  }

  return (
    <SpeakingModal
      bumpkinParts={NPC_WEARABLES.bailey}
      message={[
        { text: t("weather.springIntro.one") },
        { text: t("weather.springIntro.two") },
        {
          text: t("weather.springIntro.three"),
          actions: [
            {
              text: t("temperateSeason.acknowledge"),
              cb: () => {
                setHasReadTemperateSeasonTutorial();
                if (onAcknowledge) onAcknowledge();
                else setShowForecast(true);
              },
            },
          ],
        },
      ]}
      onClose={onClose}
    />
  );
};
