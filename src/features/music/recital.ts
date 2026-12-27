/**
 * A song from its first bar to its last, as it is recorded.
 */
import {
  BARS_PER_SECTION,
  GAME_PERFORMANCE,
  composeSong,
  planOf,
  writeBar,
  type Bar,
  type Performance,
} from "./composer";
import type { ThemeName } from "./tracks";

/** How full the band is when it is recorded: everyone plays. */
const RECORDED_INTENSITY = 1;

/** Every section of the performance, once through. What the game plays ends
 *  on a held chord; a turn recorded on its own simply stops. Nothing here
 *  is left to chance, so recording a song again gives the same notes. */
export function writeSong(
  theme: ThemeName,
  seed: number,
  performance: Performance = GAME_PERFORMANCE,
): Bar[] {
  const song = composeSong(theme, seed);
  const bars = planOf(song, performance).length * BARS_PER_SECTION;

  return Array.from({ length: bars }, (_, index) =>
    writeBar(song, performance, index, RECORDED_INTENSITY),
  );
}
