/**
 * The seeds of the soundtrack's songs, in playing order. They were chosen so
 * a theme's five songs are each in a key of their own, with their own pair
 * of lead and answering instrument, and differ in their tune, its rhythm
 * and its chords; so each of a theme's lead instruments is heard; so two or
 * three songs in five lift the Mayhem a tone; and so the tunes move by step
 * and small leaps within the pentatonic. Changing a seed, or anything the
 * composer draws from one, means recording that song again.
 */
import type { ThemeName } from "./tracks";

export const SOUNDTRACK: Record<ThemeName, readonly number[]> = {
  spring: [4073, 3733, 562, 1965, 323],
  summer: [1870, 4041, 3953, 1404, 2760],
  autumn: [255, 4176, 4729, 2252, 850],
  winter: [2602, 492, 977, 269, 1862],
  village: [4593, 3356, 4129, 3575, 1050],
};
