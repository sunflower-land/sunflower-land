/**
 * The recorded soundtrack: what the recording script and the game must agree
 * on. Plain data, so the game can import it without the music generator.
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

/** The least a song lasts. It then plays on to the end of its section, so
 *  a file always finishes on a cadence. */
export const SONG_SECONDS = 165;

/** What a file carries after its last bar: the strings and the room dying
 *  away, and a breath before the next song. */
export const TRACK_TAIL_S = 1.5;

/** `song` counts from 1, as the files do. */
export function trackFileName(theme: ThemeName, song: number): string {
  return `${theme}_${song}.m4a`;
}
