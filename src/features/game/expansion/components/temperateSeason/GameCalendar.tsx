import React, { useContext, useState, useSyncExternalStore } from "react";
import { Context } from "../../../GameProvider";
import type { MachineState } from "../../../lib/gameMachine";
import { useSelector } from "@xstate/react";
import calendarIcon from "assets/icons/calendar.webp";
import { PIXEL_SCALE } from "../../../lib/constants";
import { Modal } from "components/ui/Modal";
import { SUNNYSIDE } from "assets/sunnyside";
import {
  getHasReadTemperateSeasonTutorial,
  subscribeTemperateSeasonTutorial,
} from "features/game/lib/temperateSeason";
import { RoundButton } from "components/ui/RoundButton";
import { isMobile } from "mobile-device-detect";
import { useNow } from "lib/utils/hooks/useNow";
import { PRE_ACTION_TICK_MS } from "features/game/lib/timerDisplay";
import { getActiveWeather } from "features/game/types/weather";
import { WeatherForecast, WEATHER_EVENT_ICONS } from "./WeatherForecast";
import { WeatherIntroduction } from "./WeatherIntroduction";

const _weather = (state: MachineState) => state.context.state.weather;

interface GameCalendarButtonProps {
  onClick: () => void;
  showTutorial: boolean;
  /** The running weather event's icon, shown on the button's corner. */
  badge?: string;
}
const GameCalendarButton: React.FC<GameCalendarButtonProps> = ({
  onClick,
  showTutorial,
  badge,
}) => (
  <div
    className="absolute"
    style={{
      top: `${PIXEL_SCALE * (isMobile ? 37 : 38)}px`,
      left: `${PIXEL_SCALE * (isMobile ? 4 : 5)}px`,
    }}
  >
    <RoundButton
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      buttonSize={isMobile ? 15 : 18}
    >
      <img
        src={calendarIcon}
        className="absolute group-active:translate-y-[2px]"
        style={{
          width: `${PIXEL_SCALE * (isMobile ? 9 : 10)}px`,
          left: `${PIXEL_SCALE * (isMobile ? 2.5 : 3.5)}px`,
          top: `${PIXEL_SCALE * (isMobile ? 2 : 3)}px`,
        }}
      />
      {badge && (
        <img
          src={badge}
          className="absolute object-contain group-active:translate-y-[2px]"
          style={{
            width: `${PIXEL_SCALE * (isMobile ? 7 : 8)}px`,
            height: `${PIXEL_SCALE * (isMobile ? 7 : 8)}px`,
            right: `${PIXEL_SCALE * -2}px`,
            top: `${PIXEL_SCALE * -2}px`,
          }}
        />
      )}
      {showTutorial && (
        <img
          className="absolute cursor-pointer group-hover:img-highlight z-30 animate-pulsate"
          src={SUNNYSIDE.icons.click_icon}
          onClick={() => onClick()}
          style={{
            width: `${PIXEL_SCALE * (isMobile ? 12 : 15)}px`,
            left: `${PIXEL_SCALE * (isMobile ? 10 : 12)}px`,
            top: `${PIXEL_SCALE * (isMobile ? 10 : 12)}px`,
          }}
        />
      )}
    </RoundButton>
  </div>
);

export const GameCalendar: React.FC = () => {
  const { gameService } = useContext(Context);

  const weather = useSelector(gameService, _weather);
  const now = useNow({ live: true, intervalMs: PRE_ACTION_TICK_MS });
  const activeWeather = getActiveWeather({ weather, now });
  const badge = activeWeather && WEATHER_EVENT_ICONS[activeWeather.name];
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  // Synced with storage so an intro shown elsewhere (after the spring
  // upgrade) clears the pulsing hand too.
  const hasReadTutorial = useSyncExternalStore(
    subscribeTemperateSeasonTutorial,
    getHasReadTemperateSeasonTutorial,
  );

  return (
    <>
      <Modal show={isCalendarOpen} onHide={() => setIsCalendarOpen(false)}>
        {hasReadTutorial ? (
          <WeatherForecast now={now} />
        ) : (
          <WeatherIntroduction onClose={() => setIsCalendarOpen(false)} />
        )}
      </Modal>
      <GameCalendarButton
        onClick={() => setIsCalendarOpen(!isCalendarOpen)}
        showTutorial={!hasReadTutorial}
        badge={badge}
      />
    </>
  );
};
