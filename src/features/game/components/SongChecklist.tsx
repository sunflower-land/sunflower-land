import React, { useSyncExternalStore } from "react";
import {
  ORIGINAL_SONGS,
  getPlaylist,
  isSongIncluded,
  type Song,
} from "assets/songs/playlist";
import { Checkbox } from "components/ui/Checkbox";
import { Label } from "components/ui/Label";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { setSongIncluded, subscribeToSong } from "lib/utils/musicPlayer";
import { getSongChoices } from "lib/utils/songChoices";
import { useSound } from "lib/utils/hooks/useSound";

const GROUPS: { title: TranslationKeys; songs: Song[] }[] = [
  { title: "season.spring", songs: getPlaylist("spring") },
  { title: "season.summer", songs: getPlaylist("summer") },
  { title: "season.autumn", songs: getPlaylist("autumn") },
  { title: "season.winter", songs: getPlaylist("winter") },
  { title: "world.plaza", songs: getPlaylist("village") },
  { title: "music.songs.original", songs: ORIGINAL_SONGS },
];

/** Which songs the music plays, as a checkbox each. */
export const SongChecklist: React.FC = () => {
  const { t } = useAppTranslation();
  const button = useSound("button");
  const choices = useSyncExternalStore(subscribeToSong, getSongChoices);

  return (
    <div className="mt-4">
      <p className="mb-2">{t("music.songs")}</p>
      <div className="max-h-60 overflow-y-auto scrollable pr-1">
        {GROUPS.map(({ title, songs }) => (
          <div key={title} className="mb-3">
            <Label type="default" className="mb-1">
              {t(title)}
            </Label>
            {songs.map((song) => {
              const isIncluded = isSongIncluded(song, choices);
              const toggle = () => setSongIncluded(song, !isIncluded);

              return (
                <div key={song.id} className="flex items-center py-1">
                  <div className="shrink-0">
                    <Checkbox
                      checked={isIncluded}
                      onChange={toggle}
                      aria-label={song.name}
                    />
                  </div>
                  <div
                    className="flex-1 min-w-0 pl-2 cursor-pointer"
                    onClick={() => {
                      button.play();
                      toggle();
                    }}
                  >
                    <p className="text-xs">{song.name}</p>
                    <p className="text-xxs">{song.artist}</p>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};
