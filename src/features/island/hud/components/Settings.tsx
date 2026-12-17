import React, { useContext, useRef, useState } from "react";
import { useSelector } from "@xstate/react";

import { PIXEL_SCALE } from "features/game/lib/constants";
import { AudioControlsProvider } from "features/game/components/AudioControlsContext";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { getSong, getStartingSong } from "assets/songs/playlist";
import settings from "assets/icons/settings.png";
import { GameOptionsModal } from "./settings-menu/GameOptions";
import { useSound } from "lib/utils/hooks/useSound";
import { useNow } from "lib/utils/hooks/useNow";
import { useIsMusicPaused } from "lib/utils/hooks/useIsMusicPaused";
import { RoundButton } from "components/ui/RoundButton";
import { useVisiting } from "lib/utils/visitUtils";

const buttonWidth = PIXEL_SCALE * 22;
const buttonHeight = PIXEL_SCALE * 23;

const _season = (state: MachineState) => state.context.state.season.season;

interface Props {
  isFarming: boolean;
}

export const Settings: React.FC<Props> = ({ isFarming }) => {
  const { gameService } = useContext(Context);
  const [openSettingsMenu, setOpenSettingsMenu] = useState(false);
  const { isVisiting } = useVisiting();

  const button = useSound("button");

  // music controls

  const season = useSelector(gameService, _season);
  const now = useNow();
  const [songNumber, setSongNumber] = useState(() => getStartingSong(now));
  const { isMusicPaused } = useIsMusicPaused();
  const musicPlayer = useRef<HTMLAudioElement>(null);

  const handlePreviousSong = () => setSongNumber((current) => current - 1);
  const handleNextSong = () => setSongNumber((current) => current + 1);

  const song = getSong(isFarming ? season : "village", songNumber);

  if (isVisiting) {
    return null;
  }

  return (
    <AudioControlsProvider
      musicPlayer={musicPlayer}
      song={song}
      handlePreviousSong={handlePreviousSong}
      handleNextSong={handleNextSong}
    >
      <audio
        ref={musicPlayer}
        onEnded={handleNextSong}
        // Needed to play the music through Web Audio (the volume slider)
        crossOrigin="anonymous"
        src={song.path}
        className="hidden"
        // A change of song must not start music the player has paused
        autoPlay={!isMusicPaused}
        muted={true}
        controls
      />
      <>
        <GameOptionsModal
          show={openSettingsMenu}
          onClose={() => setOpenSettingsMenu(false)}
        />
        <div
          className="relative"
          style={{ height: `${buttonHeight}px`, width: `${buttonWidth}px` }}
        >
          <RoundButton
            onClick={() => {
              button.play();
              setOpenSettingsMenu(true);
            }}
          >
            <img
              src={settings}
              className="absolute group-active:translate-y-[2px]"
              style={{
                top: `${PIXEL_SCALE * 4}px`,
                left: `${PIXEL_SCALE * 4}px`,
                width: `${PIXEL_SCALE * 14}px`,
              }}
            />
          </RoundButton>
        </div>
      </>
    </AudioControlsProvider>
  );
};
