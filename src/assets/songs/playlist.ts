import { THEME_NAMES, type ThemeName } from "features/music/tracks";
import { CONFIG } from "lib/config";

export interface Song {
  /** Names the song in the player's saved choices, so it must not change. */
  id: string;
  artist: string;
  name: string;
  path: string;
}

/** The farm plays its season; the plaza and the rest of the world share one. */
export type PlaylistName = ThemeName;

/** Each place's songs, in the order they play and are numbered on file. They
 *  are written and recorded by `scripts/music/western`, whose README says how
 *  they should sound (rootin'-tootin'-shootin') and be named (they are not). */
const SONG_NAMES: Record<PlaylistName, readonly string[]> = {
  spring: ["Sunflower Seeds", "Hen House Morning", "Petal Paradise"],
  summer: ["Corn Maze", "Honey Harvest", "Around the Fire Pit"],
  autumn: ["Pumpkin Soup", "Scarecrow on Watch", "Potato Patch"],
  winter: ["Snow on the Barn", "Kale Stew", "Goblin Brunch"],
  village: ["Bumpkin Plaza", "Betty's Market", "Goblins and Bumpkins"],
};

/** About how long a song lasts. Only chooses which song a newcomer starts
 *  on, which moves on this often; once started, a song plays to its end. */
export const SONG_SECONDS = 120;

export const getPlaylist = (playlist: PlaylistName): Song[] =>
  SONG_NAMES[playlist].map((name, index) => ({
    id: `western_${playlist}_${index + 1}`,
    artist: "Sunflower Land",
    name,
    path: `${CONFIG.PROTECTED_IMAGE_URL}/songs/western/${playlist}_${index + 1}.m4a`,
  }));

/** The game's first soundtrack. Off until the player turns a song on, which
 *  then plays in every season and in the plaza. */
export const ORIGINAL_SONGS: Song[] = [
  {
    id: "willow_tree",
    artist: "Romy",
    name: "Willow Tree",
    path: `${CONFIG.PROTECTED_IMAGE_URL}/songs/willow_tree.mp3`,
  },
  {
    id: "mountain_escape",
    artist: "Romy & Rick",
    name: "Mountain Escape",
    path: `${CONFIG.PROTECTED_IMAGE_URL}/songs/mountain_escape.mp3`,
  },
];

const ALL_SONGS: Song[] = [
  ...THEME_NAMES.flatMap(getPlaylist),
  ...ORIGINAL_SONGS,
];

/** The songs the player has turned on or off, by id. The rest are as they
 *  come: the original songs off, all others on. */
export type SongChoices = Record<string, boolean>;

export const isSongIncluded = (song: Song, choices: SongChoices): boolean =>
  choices[song.id] ?? !ORIGINAL_SONGS.some(({ id }) => id === song.id);

/**
 * What plays in a place: its own songs and the original ones, less those
 * turned off. With none of them left it is every song that is on, so there
 * is only silence when the player has turned them all off.
 */
export const getPlayableSongs = (
  playlist: PlaylistName,
  choices: SongChoices,
): Song[] => {
  const isIncluded = (song: Song) => isSongIncluded(song, choices);
  const here = [...getPlaylist(playlist), ...ORIGINAL_SONGS].filter(isIncluded);

  return here.length > 0 ? here : ALL_SONGS.filter(isIncluded);
};

/**
 * The song a visit starts on. It is read off the clock, so players who arrive
 * together hear the same one and a later visit opens on another.
 */
export const getStartingSong = (
  playable: Song[],
  now: number,
): Song | undefined =>
  playable[Math.floor(now / (SONG_SECONDS * 1000)) % playable.length];

/**
 * The playable song after (or, stepping by -1, before) `current`, which need
 * not be playable itself: it may just have been turned off.
 */
export const getNextSong = (
  playable: Song[],
  current: Song,
  step: 1 | -1,
): Song | undefined => {
  const from = ALL_SONGS.findIndex(({ id }) => id === current.id);

  for (let away = 1; away <= ALL_SONGS.length; away++) {
    const index = (from + step * away + ALL_SONGS.length) % ALL_SONGS.length;
    const song = playable.find(({ id }) => id === ALL_SONGS[index].id);
    if (song) return song;
  }

  return undefined;
};
