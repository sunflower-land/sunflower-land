/**
 * Crowd level of detail for other players in a world scene [BaseScene].
 *
 * With hundreds of players on screen, only the nearest (and anyone the
 * player follows or is interacting with) get full detail: name, aura and
 * pet. The rest are drawn as their Bumpkin only, and their name shows on
 * hover or tap. In a crowd with more players in view than the name budget,
 * names that would land on a nearer player's name are left out, so it
 * doesn't turn into a block of text. With fewer in view everyone keeps
 * their name: thinning a handful of players made names blink as people
 * walked past each other.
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
  /** Their name is showing now: it stays until another name covers it. */
  named?: boolean;
};

/** World px a name that is not showing yet needs clear on each side. */
export type NameGap = { x: number; y: number };

/** Boxes that share area; touching edges don't count. */
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

const padded = (box: Box, gap: NameGap): Box => ({
  x: box.x - gap.x,
  y: box.y - gap.y,
  width: box.width + gap.x * 2,
  height: box.height + gap.y * 2,
});

/**
 * Who gets full detail and whose name shows.
 *
 * Names are steady: a name already showing stays until a nearer showing
 * name really covers it, and comes back only once it has `gap` clear around
 * it. Re-ranking everyone by distance on each pick instead made names swap
 * places (measured on the live Plaza: about 290 name changes a minute with
 * 16 players in view).
 */
export function assignCrowdDetail(
  candidates: DetailCandidate[],
  budget: CrowdBudget,
  gap: NameGap = { x: 0, y: 0 },
): { full: Set<string>; names: Set<string> } {
  const ranked = [...candidates].sort(
    (a, b) =>
      Number(!!b.priority) - Number(!!a.priority) || a.distance - b.distance,
  );

  const full = new Set<string>();
  for (const candidate of ranked) {
    if (full.size >= budget.fullDetail) break;
    full.add(candidate.id);
  }

  const names = new Set<string>();
  const eligible = ranked.filter((candidate) => full.has(candidate.id));

  // Few enough in view to name them all
  if (candidates.length <= budget.names) {
    eligible.forEach((candidate) => names.add(candidate.id));
    return { full, names };
  }

  const placed: Box[] = [];
  const place = (candidate: DetailCandidate, box: Box) => {
    if (names.size >= budget.names) return;
    if (placed.some((other) => overlaps(other, box))) return;
    names.add(candidate.id);
    placed.push(candidate.name);
  };

  // Names already showing keep their place, nearest first
  eligible.forEach((candidate) => {
    if (candidate.named) place(candidate, candidate.name);
  });
  // Then new names, where there is room to spare
  eligible.forEach((candidate) => {
    if (!candidate.named) place(candidate, padded(candidate.name, gap));
  });

  return { full, names };
}
