import React, { useContext, useEffect, useState } from "react";

import { PIXEL_SCALE } from "features/game/lib/constants";
import type { BuildingProps } from "../Building";
import { Context } from "features/game/GameProvider";
import { LetterBox } from "features/farming/mail/LetterBox";
import { SUNNYSIDE } from "assets/sunnyside";
import { BuildingImageWrapper } from "../BuildingImageWrapper";
import { useNavigate } from "react-router";
import { useVisiting } from "lib/utils/visitUtils";
import { getHelpRequired } from "features/game/types/monuments";
import { useSelector } from "@xstate/react";
import type { MachineState } from "features/game/lib/gameMachine";
import { onGameEvent } from "features/game/lib/gameService";
import { HomeBumpkins } from "../house/HomeBumpkins";
import { DailyReward } from "features/game/expansion/components/dailyReward/DailyReward";
import { getHomeRoute } from "features/island/buildings/lib/getHomeRoute";
import { saveIslandScrollPosition } from "features/game/expansion/lib/islandScroll";

const _game = (state: MachineState) => state.context.state;
const _farmId = (state: MachineState) => state.context.farmId;
export const TownCenter: React.FC<BuildingProps> = ({ isBuilt }) => {
  const { gameService, showAnimations } = useContext(Context);
  const { isVisiting } = useVisiting();
  const game = useSelector(gameService, _game);
  const farmId = useSelector(gameService, _farmId);
  const navigate = useNavigate();

  const [showHeart, setShowHeart] = useState(false);

  const handleClick = () => {
    if (isBuilt) {
      saveIslandScrollPosition();
      navigate(getHomeRoute({ game, isVisiting, farmId }));

      // Add future on click actions here
      return;
    }
  };

  useEffect(() => {
    let timeout: NodeJS.Timeout;

    onGameEvent(gameService, (event) => {
      if (event.type === "recipes.collected") {
        setShowHeart(true);
        timeout = setTimeout(() => setShowHeart(false), 3000);
      }
    });

    return () => {
      if (timeout) {
        clearTimeout(timeout);
      }
    };
  }, []);

  const helpRequired = getHelpRequired({ game });
  const homeHelpRequired = helpRequired.tasks.home.count;

  return (
    <div className="absolute h-full w-full">
      <BuildingImageWrapper name="Town Center" onClick={handleClick}>
        <img
          src={SUNNYSIDE.building.townCenter}
          className="absolute pointer-events-none"
          style={{
            width: `${PIXEL_SCALE * 62}px`,
            bottom: `${PIXEL_SCALE * 0}px`,
            left: `${PIXEL_SCALE * 1}px`,
          }}
        />
        {isVisiting && homeHelpRequired > 0 && (
          <div className="pointer-events-auto cursor-pointer">
            <div
              className="relative mr-2"
              style={{
                width: `${PIXEL_SCALE * 20}px`,
                top: `${PIXEL_SCALE * -8}px`,
                right: 0,
              }}
            >
              <img className="w-full" src={SUNNYSIDE.icons.disc} />
              <img
                className="absolute"
                src={SUNNYSIDE.icons.drag}
                style={{
                  width: `${PIXEL_SCALE * 14}px`,
                  right: `${PIXEL_SCALE * 3}px`,
                  top: `${PIXEL_SCALE * 2}px`,
                  zIndex: 1000,
                }}
              />
            </div>
          </div>
        )}
      </BuildingImageWrapper>

      <div
        className="absolute"
        style={{
          left: `${PIXEL_SCALE * 16}px`,
          top: `${PIXEL_SCALE * 14}px`,
        }}
      >
        <DailyReward />
      </div>

      <div
        className="absolute w-full pointer-events-auto"
        style={{
          bottom: `${PIXEL_SCALE * 26.5}px`,
          left: `${PIXEL_SCALE * 4}px`,
        }}
      >
        <HomeBumpkins game={game} />
      </div>

      <div
        className="absolute"
        style={{
          top: 0,
          left: `${PIXEL_SCALE * 4}px`,
        }}
      >
        <LetterBox />
      </div>

      <img
        src={SUNNYSIDE.icons.heart}
        className={
          "absolute transition-opacity pointer-events-none" +
          (showAnimations ? " animate-float" : "")
        }
        style={{
          width: `${PIXEL_SCALE * 10}px`,
          top: `${PIXEL_SCALE * 10}px`,
          left: `${PIXEL_SCALE * 8}px`,
          // Only while the Bumpkin stands by the house; a Bumpkin placed on
          // the farm gets the heart above it instead (PlacedBumpkin).
          opacity: showHeart && !game.bumpkin?.coordinates ? 1 : 0,
        }}
      />
    </div>
  );
};
