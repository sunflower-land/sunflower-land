import React, {
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useSelector } from "@xstate/react";

import { PIXEL_SCALE } from "features/game/lib/constants";
import { AudioControlsProvider } from "features/game/components/AudioControlsContext";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  getCurrentSong,
  getMusicPlayer,
  playPlaylist,
  silenceMusic,
  stepSong,
  subscribeToSong,
} from "lib/utils/musicPlayer";
import settings from "assets/icons/settings.png";
import { GameOptionsModal } from "./settings-menu/GameOptions";
import { useSound } from "lib/utils/hooks/useSound";
import { useNow } from "lib/utils/hooks/useNow";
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
  const playlist = isFarming ? season : "village";
  // The player outlives this button, so the music carries on between HUDs
  const musicPlayer = useRef<HTMLAudioElement | null>(getMusicPlayer());
  const song = useSyncExternalStore(subscribeToSong, getCurrentSong);

  useEffect(() => {
    // There is no music on a visit, whether it was come to from the farm
    // or the game was opened straight into it
    if (isVisiting) {
      silenceMusic();
      return;
    }

    playPlaylist(playlist, now);
  }, [playlist, now, isVisiting]);

  const handlePreviousSong = () => stepSong(-1);
  const handleNextSong = () => stepSong(1);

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
