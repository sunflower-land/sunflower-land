import { SOUNDTRACK } from "features/music/soundtrack";
import {
  SONG_SECONDS,
  THEME_NAMES,
  trackFileName,
} from "features/music/tracks";
import type { TemperateSeasonName } from "features/game/types/game";
import {
  ORIGINAL_SONGS,
  getNextSong,
  getPlayableSongs,
  getPlaylist,
  getStartingSong,
  isSongIncluded,
  type Song,
} from "../playlist";

const SEASONS: Record<TemperateSeasonName, true> = {
  spring: true,
  summer: true,
  autumn: true,
  winter: true,
};

const PLAYLISTS = [
  ...(Object.keys(SEASONS) as TemperateSeasonName[]),
  "village" as const,
];

const ids = (songs: Song[]) => songs.map(({ id }) => id);

describe("playlist", () => {
  it("covers every season and the village, and nothing else", () => {
    expect([...PLAYLISTS].sort()).toEqual([...THEME_NAMES].sort());
  });

  it.each(PLAYLISTS)("plays the files %s was recorded to", (playlist) => {
    const recorded = SOUNDTRACK[playlist].map(
      (_, index) => `songs/farm/${trackFileName(playlist, index + 1)}`,
    );
    const played = getPlaylist(playlist).map(({ path }) =>
      path.slice(path.indexOf("songs/farm/")),
    );

    expect(played).toEqual(recorded);
    expect(played[0]).toBe(`songs/farm/${playlist}_1.m4a`);
  });

  it("gives every song a name of its own", () => {
    const names = PLAYLISTS.flatMap(getPlaylist).map(({ name }) => name);

    expect(names).toHaveLength(25);
    expect(new Set(names).size).toBe(25);
  });

  it("has the original songs off and all the others on by default", () => {
    for (const playlist of PLAYLISTS) {
      expect(getPlayableSongs(playlist, {})).toEqual(getPlaylist(playlist));
    }
    expect(ORIGINAL_SONGS.map(({ id }) => id)).toEqual([
      "willow_tree",
      "mountain_escape",
    ]);
    expect(ORIGINAL_SONGS.some((song) => isSongIncluded(song, {}))).toBe(false);
  });

  it("plays an original song everywhere once it is turned on", () => {
    for (const playlist of PLAYLISTS) {
      expect(ids(getPlayableSongs(playlist, { willow_tree: true }))).toEqual([
        ...ids(getPlaylist(playlist)),
        "willow_tree",
      ]);
    }
  });

  it("leaves out a song that is turned off", () => {
    expect(ids(getPlayableSongs("spring", { spring_2: false }))).toEqual([
      "spring_1",
      "spring_3",
      "spring_4",
      "spring_5",
    ]);
  });

  it("plays the songs that are on elsewhere when none here are", () => {
    const only = (...on: string[]) =>
      Object.fromEntries(
        [...PLAYLISTS.flatMap(getPlaylist), ...ORIGINAL_SONGS].map(({ id }) => [
          id,
          on.includes(id),
        ]),
      );

    expect(ids(getPlayableSongs("spring", only("winter_2")))).toEqual([
      "winter_2",
    ]);
    expect(getPlayableSongs("spring", only())).toEqual([]);
  });

  it("steps through the playable songs and round, in both directions", () => {
    const [first, second, , , last] = getPlaylist("winter");
    const playable = [...getPlaylist("winter"), ORIGINAL_SONGS[0]];

    expect(getNextSong(playable, first, 1)).toEqual(second);
    expect(getNextSong(playable, last, 1)).toEqual(ORIGINAL_SONGS[0]);
    expect(getNextSong(playable, ORIGINAL_SONGS[0], 1)).toEqual(first);
    expect(getNextSong(playable, first, -1)).toEqual(ORIGINAL_SONGS[0]);
  });

  it("steps on from a song that has just been turned off", () => {
    const [first, second, third] = getPlaylist("spring");

    expect(getNextSong([first, third], second, 1)).toEqual(third);
    expect(getNextSong([first, third], second, -1)).toEqual(first);
    expect(getNextSong([], second, 1)).toBeUndefined();
  });

  it("goes round to the same song when it is the only one", () => {
    const [only] = getPlaylist("summer");

    expect(getNextSong([only], only, 1)).toEqual(only);
  });

  it("starts players who arrive together on the same song", () => {
    const slot = SONG_SECONDS * 1000;
    const start = 1000 * slot;
    const songs = getPlaylist("spring");

    expect(getStartingSong(songs, start)).toEqual(songs[0]);
    expect(getStartingSong(songs, start + slot - 1)).toEqual(songs[0]);
    expect(getStartingSong(songs, start + slot)).toEqual(songs[1]);
    expect(getStartingSong([], start)).toBeUndefined();
  });
});
