import React, { useContext } from "react";
import { Modal } from "components/ui/Modal";
import { Context } from "features/game/GameProvider";
import { setHasReadTemperateSeasonTutorial } from "features/game/lib/temperateSeason";
import { SeasonsIntroduction } from "./SeasonsIntroduction";
import { WeatherIntroduction } from "./WeatherIntroduction";
import { useTimeBasedFeatureAccess } from "lib/utils/hooks/useTimeBasedFeatureAccess";

/**
 * The one-time introduction to seasons. The turn of a season itself is
 * announced on the farm [farmEngine/seasonBanner].
 */
export const SeasonChanged: React.FC = () => {
  const { gameService } = useContext(Context);
  const weatherOn = useTimeBasedFeatureAccess("WEATHER");

  const acknowledge = () => {
    setHasReadTemperateSeasonTutorial();
    gameService.send({ type: "ACKNOWLEDGE" });
  };

  return (
    <Modal show onHide={acknowledge}>
      {weatherOn ? (
        // Ends on this week's forecast, closed by tapping outside it.
        <WeatherIntroduction onClose={acknowledge} />
      ) : (
        <SeasonsIntroduction onClose={acknowledge} />
      )}
    </Modal>
  );
};
