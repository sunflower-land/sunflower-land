import {
  SONG_NAMES,
  SONG_SECONDS,
  trackFileName,
  type ThemeName,
} from "features/music/tracks";
import { CONFIG } from "lib/config";

export interface Song {
  artist: string;
  name: string;
  path: string;
}

/** The farm plays its season; the plaza and the rest of the world share one. */
export type PlaylistName = ThemeName;

export const getPlaylist = (playlist: PlaylistName): Song[] =>
  SONG_NAMES[playlist].map((name, index) => ({
    artist: "Sunflower Land",
    name,
    path: `${CONFIG.PROTECTED_IMAGE_URL}/songs/farm/${trackFileName(playlist, index + 1)}`,
  }));

/**
 * The song a visit starts on. It is read off the clock, so players who arrive
 * together hear the same one and a later visit opens on another.
 */
export const getStartingSong = (now: number): number =>
  Math.floor(now / (SONG_SECONDS * 1000));

/** Song numbers count on in either direction and wrap round the playlist. */
export const getSong = (playlist: PlaylistName, songNumber: number): Song => {
  const songs = getPlaylist(playlist);
  const index = ((songNumber % songs.length) + songs.length) % songs.length;

  return songs[index];
};
