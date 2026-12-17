/**
 * A song from its first bar to its last, as it is recorded.
 */
import {
  BARS_PER_SECTION,
  Composer,
  GAME_PERFORMANCE,
  barSeconds,
  composeSong,
  type Bar,
  type Performance,
} from "./composer";
import { SONG_SECONDS, type ThemeName } from "./tracks";

/** How full the band is when it is recorded: the arc as it was written. */
const RECORDED_INTENSITY = 1;

/** Whole sections until the song has lasted long enough, the last of them
 *  coming to rest. The performance is seeded from the song too, so recording
 *  it again gives the same notes. */
export function writeSong(
  theme: ThemeName,
  song: number,
  performance: Performance = GAME_PERFORMANCE,
): Bar[] {
  const composer = new Composer(song);
  const sectionSeconds =
    BARS_PER_SECTION * barSeconds(composeSong(theme, song));
  const sections = Math.ceil(SONG_SECONDS / sectionSeconds);

  return Array.from({ length: sections * BARS_PER_SECTION }, (_, index) =>
    composer.nextBar({
      theme,
      song,
      performance,
      intensity: RECORDED_INTENSITY,
      closing: index >= (sections - 1) * BARS_PER_SECTION,
      closesNext: index >= (sections - 2) * BARS_PER_SECTION,
    }),
  );
}
