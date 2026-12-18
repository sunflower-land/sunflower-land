import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import type { PanelTabs } from "features/game/components/CloseablePanel";
import { useGame } from "features/game/GameProvider";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import React, { useState } from "react";

import weatherIcon from "assets/icons/temperature.webp";
import calendarIcon from "assets/icons/calendar.webp";
import type { MachineState } from "features/game/lib/gameMachine";
import { useSelector } from "@xstate/react";
import { NPC_WEARABLES } from "lib/npcs";
import { WeatherGuide } from "./WeatherGuide";
import { SpeakingModal } from "features/game/components/SpeakingModal";
import { useTimeBasedFeatureAccess } from "lib/utils/hooks/useTimeBasedFeatureAccess";
import { WeatherItemShop } from "./WeatherItemShop";
import { useStarterWeatherItem } from "./useStarterWeatherItem";
import type { WeatherEventName } from "features/game/types/weather";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { LegacyWeatherShop } from "./LegacyWeatherShop";
import { Label } from "components/ui/Label";
import { SUNNYSIDE } from "assets/sunnyside";
import { getIslandName } from "features/game/types/game";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";

function hasReadIntro() {
  const intro = localStorage.getItem("temperateSeasonIntro");
  return intro === "true";
}

function acknowledgeIntro() {
  localStorage.setItem("temperateSeasonIntro", "true");
}

const _state = (state: MachineState) => state.context.state;

/** Bailey offering the free item, by the threat it's for. */
const STARTER_LINES: Partial<Record<WeatherEventName, TranslationKeys>> = {
  flood: "weather.starter.shop.flood",
  insectPlague: "weather.starter.shop.insectPlague",
  tornado: "weather.starter.shop.tornado",
  greatFreeze: "weather.starter.shop.greatFreeze",
  heavyRains: "weather.starter.shop.heavyRains",
};

interface Props {
  onClose: () => void;
}
export const WeatherShop: React.FC<Props> = ({ onClose }) => {
  const { gameService } = useGame();
  const { t } = useAppTranslation();
  type Tab = "sale" | "guide";
  const [tab, setTab] = useState<Tab>("sale");

  const [showIntro, setShowIntro] = useState(!hasReadIntro());
  const [showStarter, setShowStarter] = useState(true);
  const [claimed, setClaimed] = useState(false);
  const starter = useStarterWeatherItem();

  const state = useSelector(gameService, _state);

  const hasWeather = useTimeBasedFeatureAccess("WEATHER");
  // Weather items are for the rougher weather from the Desert onward.
  const isLocked =
    hasWeather && !hasRequiredIslandExpansion(state.island.type, "desert");

  if (claimed) {
    return (
      <SpeakingModal
        onClose={onClose}
        bumpkinParts={NPC_WEARABLES["bailey"]}
        message={[{ text: t("weather.starter.goHome") }]}
      />
    );
  }

  const starterLine = starter && STARTER_LINES[starter.event.name];

  // The free item replaces Bailey's welcome.
  if (starterLine && showStarter) {
    return (
      <SpeakingModal
        onClose={() => {
          acknowledgeIntro();
          setShowIntro(false);
          setShowStarter(false);
        }}
        bumpkinParts={NPC_WEARABLES["bailey"]}
        message={[{ text: t(starterLine) }]}
      />
    );
  }

  // Below the Desert the locked Sale tab already says why, so Bailey's welcome
  // waits (unread) for the player's first visit from the Desert.
  if (showIntro && !isLocked) {
    return (
      <SpeakingModal
        onClose={() => {
          acknowledgeIntro();
          setShowIntro(false);
        }}
        bumpkinParts={NPC_WEARABLES["bailey"]}
        message={[
          {
            text: t("season.welcomeToTheWeatherShop"),
          },
        ]}
      />
    );
  }

  return (
    <CloseButtonPanel
      tabs={
        [
          { id: "sale", icon: weatherIcon, name: t("sale") },
          { id: "guide", icon: calendarIcon, name: t("guide") },
        ] satisfies PanelTabs<Tab>[]
      }
      currentTab={tab}
      setCurrentTab={setTab}
      onClose={onClose}
      container={OuterPanel}
      bumpkinParts={NPC_WEARABLES["bailey"]}
    >
      {tab === "sale" && isLocked && (
        <InnerPanel className="flex flex-col items-center p-2">
          <Label type="formula" icon={SUNNYSIDE.icons.lock} className="mb-2">
            {t("islandupgrade.requiredIsland", {
              islandType: getIslandName("desert"),
            })}
          </Label>
          <p className="text-sm text-center">{t("weatherShop.desertOnly")}</p>
        </InnerPanel>
      )}
      {tab === "sale" &&
        !isLocked &&
        (hasWeather ? (
          <WeatherItemShop onClaimed={() => setClaimed(true)} />
        ) : (
          <LegacyWeatherShop />
        ))}
      {tab === "guide" && (
        <InnerPanel>
          <WeatherGuide />
        </InnerPanel>
      )}
    </CloseButtonPanel>
  );
};
