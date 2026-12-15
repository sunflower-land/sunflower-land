/**
 * Crowd level of detail for other players in a world scene [BaseScene].
 *
 * With hundreds of players on screen, only the nearest (and anyone the
 * player follows or is interacting with) get full detail: name, aura and
 * pet. The rest are drawn as their Bumpkin only, and their name shows on
 * hover or tap. Names that would land on a nearer player's name are left
 * out, so a dense crowd doesn't turn into a block of text.
 *
 * The budgets are per platform and were picked from the world perf rig
 * (docs/plaza-performance/scripts) at 600 players.
 */
export type CrowdBudget = {
  /** Players drawn with name, aura and pet. */
  fullDetail: number;
  /** Names shown at once, among the full-detail players. */
  names: number;
  /** Distinct outfits loaded; players past it wear a generic look. */
  outfits: number;
  /** Outfit sheets loading at once. */
  loadConcurrency: number;
};

export type CrowdPlatform = "phone" | "desktop";

export const CROWD_BUDGETS: Record<CrowdPlatform, CrowdBudget> = {
  phone: { fullDetail: 16, names: 12, outfits: 200, loadConcurrency: 4 },
  desktop: { fullDetail: 40, names: 30, outfits: 400, loadConcurrency: 6 },
};

/** Phones and tablets (touch-first or narrow) get the phone budget. */
export function crowdPlatform({
  cssWidth,
  coarsePointer,
}: {
  cssWidth: number;
  coarsePointer: boolean;
}): CrowdPlatform {
  return coarsePointer || cssWidth < 500 ? "phone" : "desktop";
}

export type Box = { x: number; y: number; width: number; height: number };

export type DetailCandidate = {
  id: string;
  /** From the local player, in world px. */
  distance: number;
  /** Followed, interacting or otherwise important: ahead of everyone. */
  priority?: boolean;
  /** Where the player's name would be drawn, in world px. */
  name: Box;
};

/** Boxes that share area; touching edges don't count. */
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

export function assignCrowdDetail(
  candidates: DetailCandidate[],
  budget: CrowdBudget,
): { full: Set<string>; names: Set<string> } {
  const ranked = [...candidates].sort(
    (a, b) =>
      Number(!!b.priority) - Number(!!a.priority) || a.distance - b.distance,
  );

  const full = new Set<string>();
  const names = new Set<string>();
  const placed: Box[] = [];

  for (const candidate of ranked) {
    if (full.size >= budget.fullDetail) break;
    full.add(candidate.id);

    if (names.size >= budget.names) continue;
    if (placed.some((box) => overlaps(box, candidate.name))) continue;

    names.add(candidate.id);
    placed.push(candidate.name);
  }

  return { full, names };
}
