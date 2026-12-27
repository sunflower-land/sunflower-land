import type { GameState } from "features/game/types/game";

const RANKS = new WeakMap<GameState["crops"], Map<string, number>>();

/**
 * Each plot's 1-based watering rank: the position `isPlotFertile` works out
 * [plant.ts], for every plot at once. `isPlotFertile` filters and sorts all
 * the plots to answer for one, so asking it once per plot sorted the whole
 * field once per plot on every sync. This uses the same filter, the same
 * comparator and the same input order, so it gives the same ranks. Cached
 * per crops object: the machine hands out a new one whenever a plot changes.
 */
export function getPlotRanks(crops: GameState["crops"]): Map<string, number> {
  const cached = RANKS.get(crops);
  if (cached) return cached;

  const ranks = new Map<string, number>();
  Object.entries(crops)
    .filter(([, plot]) => plot.x !== undefined && plot.y !== undefined)
    .sort(([a], [b]) => (crops[a].createdAt > crops[b].createdAt ? 1 : -1))
    .forEach(([id], index) => ranks.set(id, index + 1));
  RANKS.set(crops, ranks);
  return ranks;
}

/** `isPlotFertile` for one plot, given the ranks and the supported count. */
export const isRankFertile = (
  ranks: Map<string, number>,
  plotId: string,
  supportedPlots: number,
) => (ranks.get(plotId) ?? 0) <= supportedPlots;
