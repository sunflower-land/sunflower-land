/**
 * The places that have music, and the songs the band in this folder writes
 * for them. The game takes only the places from here: what it plays is in
 * `assets/songs/playlist.ts`.
 */

export const THEME_NAMES = [
  "spring",
  "summer",
  "autumn",
  "winter",
  "village",
] as const;

export type ThemeName = (typeof THEME_NAMES)[number];

/** Each theme's songs, in the order they play and are numbered on file. */
export const SONG_NAMES: Record<ThemeName, readonly string[]> = {
  spring: [
    "Thumbprint Tulips",
    "Paper Kites",
    "Puddle Hop",
    "Button Seeds",
    "Little Clay Sprouts",
  ],
  summer: [
    "Sunbaked",
    "Straw Hat Skip",
    "Patchwork Picnic",
    "Paper Fan Breeze",
    "Lemonade Stand",
  ],
  autumn: [
    "Felted Leaves",
    "Acorn Cups",
    "Amber Thumbprints",
    "Cardboard Scarecrow",
    "Pumpkin Clay",
  ],
  winter: [
    "Cotton Snow",
    "Paper Snowflakes",
    "Warm by the Kiln",
    "Knitted Hush",
    "Woollen Lanterns",
  ],
  village: [
    "Toy Band Morning",
    "Clay Market",
    "Cobble and Button",
    "Tin Roof Tea",
    "String and Sticky Tape",
  ],
};

/** What a file carries after its last bar: the strings and the long room
 *  dying away, and a breath before the next song. */
export const TRACK_TAIL_S = 3;

/** `song` counts from 1, as the files do. */
export function trackFileName(theme: ThemeName, song: number): string {
  return `${theme}_${song}.m4a`;
}
