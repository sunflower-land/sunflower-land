import React from "react";
import play from "assets/icons/play.png";
import pause from "assets/icons/pause.png";
import arrow_next from "assets/icons/arrow_next.png";
import arrow_previous from "assets/icons/arrow_previous.png";
import sound_on from "assets/icons/sound_on.png";
import sound_off from "assets/icons/sound_off.png";
import type { Song } from "assets/songs/playlist";
import { PIXEL_SCALE } from "../lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useIsAudioMuted } from "lib/utils/hooks/useIsAudioMuted";
import { useIsMusicPaused } from "lib/utils/hooks/useIsMusicPaused";
import { useAudioVolume } from "lib/utils/hooks/useAudioVolume";
import { useSound } from "lib/utils/hooks/useSound";
import { VolumeSlider } from "components/ui/VolumeSlider";
import { SongChecklist } from "./SongChecklist";

interface Props {
  song?: Song;
  handlePreviousSong: () => void;
  handleNextSong: () => void;
}

export const AudioMenuContent: React.FC<Props> = ({
  song,
  handlePreviousSong,
  handleNextSong,
}) => {
  const { t } = useAppTranslation();

  const { isAudioMuted, toggleAudioMuted } = useIsAudioMuted();
  const { isMusicPaused, toggleMusicPaused } = useIsMusicPaused();
  const { volume: musicVolume, setVolume: setMusicVolume } =
    useAudioVolume("music");
  const { volume: effectsVolume, setVolume: setEffectsVolume } =
    useAudioVolume("effects");
  const button = useSound("button");

  return (
    <div className="p-1 relative">
      <p className="mb-2">{t("music")}</p>
      {/* Music display */}
      <div className="mb-1.5 overflow-hidden bg-brown-200">
        <p
          className="whitespace-no-wrap w-fit text-white text-sm pt-1 pb-2"
          style={{
            animation: "marquee-like-effect 10s infinite linear",
            whiteSpace: "nowrap",
            animationPlayState: isMusicPaused ? "paused" : "running",
          }}
        >
          {song ? `${song.name} - ${song.artist}` : t("music.songs.none")}
        </p>
      </div>

      {/* Music controls */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <img
            src={arrow_previous}
            className="cursor-pointer hover:img-highlight"
            onClick={() => {
              button.play();
              handlePreviousSong();
            }}
            alt="previous song button"
            style={{
              width: `${PIXEL_SCALE * 11}px`,
            }}
          />
          <img
            src={isMusicPaused ? play : pause}
            className="cursor-pointer hover:img-highlight"
            onClick={() => {
              button.play();
              toggleMusicPaused();
            }}
            alt="play / pause song button"
            style={{
              width: `${PIXEL_SCALE * 10}px`,
            }}
          />
          <img
            src={arrow_next}
            className="cursor-pointer hover:img-highlight"
            onClick={() => {
              button.play();
              handleNextSong();
            }}
            alt="next song button"
            style={{
              width: `${PIXEL_SCALE * 11}px`,
            }}
          />
        </div>
        <VolumeSlider
          className="w-1/2"
          volume={musicVolume}
          onChange={setMusicVolume}
          label={t("music.volume")}
        />
      </div>

      {/* Sound effects controls */}
      <p className="mb-2">
        {t("sound.effects")} {isAudioMuted ? t("off") : t("on")}
      </p>
      <div className="flex items-center justify-between">
        <img
          src={isAudioMuted ? sound_off : sound_on}
          className="cursor-pointer hover:img-highlight"
          onClick={() => {
            toggleAudioMuted();
            // Heard only when this turns the sound effects back on
            button.play();
          }}
          alt="mute / unmute sound effects button"
          style={{
            width: `${PIXEL_SCALE * 13}px`,
          }}
        />
        <VolumeSlider
          className="w-1/2"
          volume={effectsVolume}
          onChange={setEffectsVolume}
          // Lets the player hear the level they picked
          onRelease={button.play}
          label={t("sound.effects.volume")}
        />
      </div>

      <SongChecklist />
    </div>
  );
};
