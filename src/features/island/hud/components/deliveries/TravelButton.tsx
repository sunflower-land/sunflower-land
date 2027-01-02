import React, { useContext, useState, useSyncExternalStore } from "react";
import { useSurfaceNavigate } from "lib/utils/hooks/useSurfaceNavigate";
import { useSelector } from "@xstate/react";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { Modal } from "components/ui/Modal";
import { WorldMap } from "./WorldMap";
import { RoundButton } from "components/ui/RoundButton";
import { SUNNYSIDE } from "assets/sunnyside";
import type { PlaceableLocation } from "features/game/types/collectibles";
import farmIcon from "assets/icons/farm.webp";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  getTutorialNudge,
  type TutorialNudge,
} from "features/island/lib/tutorialNudge";
import { useStarterWeatherItem } from "features/game/expansion/components/temperateSeason/useStarterWeatherItem";
import {
  getHasReadTemperateSeasonTutorial,
  subscribeTemperateSeasonTutorial,
} from "features/game/lib/temperateSeason";
import { useSound } from "lib/utils/hooks/useSound";

interface Props {
  location?: PlaceableLocation;
}

/**
 * Bottom-left HUD button.
 *
 * On the exterior farm (`location === "farm"` or undefined) this opens the
 * WorldMap modal so the player can travel between worlds.
 *
 * Inside any farm-interior surface (home, interior, barn, greenhouse, etc.)
 * the button instead shows a "back to farm" icon (assets/icons/farm.webp) and
 * navigates the player to the mainland on click. The Home/Barn/Greenhouse
 * pages also keep their bottom Exit button; the new /interior route relies on
 * this HUD button as its only way out.
 */
// One nudge at a time across the whole farm - see getTutorialNudge
const _nudge = (state: MachineState): TutorialNudge | undefined =>
  getTutorialNudge(state.context.state);

export const Travel: React.FC<Props> = ({ location }) => {
  const [showModal, setShowModal] = useState(false);
  const navigate = useSurfaceNavigate();
  const button = useSound("button");

  const { gameService } = useContext(Context);
  const nudge = useSelector(gameService, _nudge);
  // The free weather item waits at Bailey's in the Plaza. It waits for any
  // other tutorial pointer, the calendar's included, and points only from
  // the farm.
  const starter = useStarterWeatherItem();
  const hasReadSeasonTutorial = useSyncExternalStore(
    subscribeTemperateSeasonTutorial,
    getHasReadTemperateSeasonTutorial,
  );
  const onClose = () => {
    setShowModal(false);
  };

  // With the map open, its Plaza hand takes over
  const showHelper =
    nudge === "travel-first-delivery" ||
    (!nudge &&
      !!starter &&
      hasReadSeasonTutorial &&
      location === "farm" &&
      !showModal);

  const isInsideFarm = !!location && location !== "farm";

  if (isInsideFarm) {
    return (
      <RoundButton
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          button.play();
          navigate("/");
        }}
      >
        <img
          src={farmIcon}
          id="farm-icon"
          alt="Back to farm"
          style={{
            width: `${PIXEL_SCALE * 12}px`,
            left: `${PIXEL_SCALE * 5}px`,
            top: `${PIXEL_SCALE * 4}px`,
          }}
          className="absolute group-active:translate-y-[2px]"
        />
      </RoundButton>
    );
  }

  return (
    <>
      <RoundButton
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setShowModal(true);
        }}
      >
        <img
          src={SUNNYSIDE.icons.worldIcon}
          id="world-icon"
          style={{
            width: `${PIXEL_SCALE * 12}px`,
            left: `${PIXEL_SCALE * 5}px`,
            top: `${PIXEL_SCALE * 4}px`,
          }}
          className="absolute group-active:translate-y-[2px]"
        />
        {/* Tutorial: the first delivery and the free weather item are both at
            the Plaza. Hangs off the bottom-right so it never overlaps the
            Marketplace button above. */}
        {showHelper && (
          <img
            className="absolute z-30 animate-pulsate pointer-events-none"
            src={SUNNYSIDE.icons.click_icon}
            style={{
              width: `${PIXEL_SCALE * 14}px`,
              right: `${PIXEL_SCALE * -6}px`,
              bottom: `${PIXEL_SCALE * -4}px`,
            }}
          />
        )}
      </RoundButton>
      <Modal show={showModal} dialogClassName="md:max-w-3xl" onHide={onClose}>
        <WorldMap onClose={onClose} />
      </Modal>
    </>
  );
};

export const TravelButton = React.memo(Travel);
