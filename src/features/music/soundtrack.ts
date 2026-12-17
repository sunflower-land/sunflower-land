/**
 * The seeds of the soundtrack's songs, in playing order. They were chosen so
 * a theme's five songs differ in their harmony, rhythms and figures, and so
 * no song follows one in its own key. Changing a seed, or anything the
 * composer draws from one, means recording that song again.
 */
import type { ThemeName } from "./tracks";

export const SOUNDTRACK: Record<ThemeName, readonly number[]> = {
  spring: [411, 2343, 4366, 2217, 1139],
  summer: [3006, 2987, 4448, 2979, 4322],
  autumn: [1937, 1364, 709, 3509, 4508],
  winter: [2945, 3880, 1410, 1205, 2783],
  village: [2985, 2750, 4402, 2737, 573],
};
