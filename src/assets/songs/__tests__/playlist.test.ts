import { SOUNDTRACK } from "features/music/soundtrack";
import {
  SONG_SECONDS,
  THEME_NAMES,
  trackFileName,
} from "features/music/tracks";
import type { TemperateSeasonName } from "features/game/types/game";
import { getPlaylist, getSong, getStartingSong } from "../playlist";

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

  it("wraps round in both directions", () => {
    const songs = getPlaylist("winter");

    expect(getSong("winter", 4)).toEqual(songs[4]);
    expect(getSong("winter", 5)).toEqual(songs[0]);
    expect(getSong("winter", -1)).toEqual(songs[4]);
  });

  it("always has a different song next", () => {
    for (let number = -6; number < 6; number++) {
      expect(getSong("spring", number + 1).path).not.toBe(
        getSong("spring", number).path,
      );
    }
  });

  it("starts players who arrive together on the same song", () => {
    const slot = SONG_SECONDS * 1000;
    const start = 1000 * slot;

    expect(getStartingSong(start + slot - 1)).toBe(getStartingSong(start));
    expect(getStartingSong(start + slot)).toBe(getStartingSong(start) + 1);
  });
});
