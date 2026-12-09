/**
 * Depth bands, mirroring the DOM farm's paint order (Land.tsx):
 * ocean background, then (inside the origin-centred wrapper, painted in DOM
 * order) land base (-z-10), dirt, water decor, entities; background islands
 * (z-10), dynamic clouds (z-20) and the static cloud frame (z-30) paint above
 * — the frame is the vignette at the board's edges.
 *
 * Entities (Phase 2+) get ENTITY_BASE + worldY for painter's-algorithm order,
 * so their band must comfortably contain worldY's range (±~1000 at 42
 * expansions).
 */
export const DEPTHS = {
  OCEAN: -10_000,
  LAND_BASE: -9_000,
  DIRT: -8_500,
  WATER_DECOR: -8_000,
  ENTITY_BASE: 0,
  /**
   * The water-edge cast [Land.tsx]: the Fisherman, then water traps, salt
   * placeholders and salt nodes render AFTER the row-sorted island elements,
   * so they paint (and click) over every entity whatever its row. Above the
   * entity band, below the z-indexed bands (crop-machine crops z-10, ready
   * rows z-30) that still beat them in the DOM.
   */
  COASTAL_CAST: 1_100,
  /**
   * Progress bars and timers [ProgressBarSprite]: UI over the world, so art
   * in the row below can't cover the time written inside them. Above the
   * ready-dish rows (ALWAYS_ON_TOP - 2000 + worldY), below always-on-top.
   */
  PROGRESS_BARS: 4_500,
  /**
   * Flying bees [Bee.tsx z-50]: over the ready rows (z-30) and the bars,
   * under the mushrooms (z=99999) and everything outside the land wrapper
   * (clouds) or drawn by landscaping.
   */
  BEES: 4_900,
  ALWAYS_ON_TOP: 5_000, // mushrooms' z=99999 equivalent, above entity band
  BACKGROUND_ISLANDS: 10_000,
  DYNAMIC_CLOUDS: 11_000,
  STATIC_CLOUDS: 12_000,
} as const;

/**
 * [Land.tsx islandElements] the DOM sorts island elements by row with a
 * STABLE sort over one list built category by category, so two entities on
 * the same row paint (and click) in this category order. Phaser would break
 * the tie by display-list insertion, which changes as objects are rebuilt.
 */
export const ROW_ORDER = {
  crops: 0,
  trees: 1,
  collectibles: 2,
  buildings: 3,
  minerals: 4,
  ascensionCrystals: 9,
  beehives: 10,
  flowerBeds: 11,
  fruitPatches: 12,
  oilReserves: 13,
  lavaPits: 14,
  mushrooms: 15,
  clutter: 16,
  buds: 17,
  pets: 18,
  farmHands: 19,
  bumpkin: 20,
  airdrops: 21,
} as const;

export type RowKind = keyof typeof ROW_ORDER;

/** Far below the +1/+2 offsets renderers stack their own layers with. */
const ROW_TIE_STEP = 0.001;

/** The entity-band depth for an entity of `kind` whose row is at `worldY`. */
export const rowDepth = (worldY: number, kind: RowKind) =>
  DEPTHS.ENTITY_BASE + worldY + ROW_ORDER[kind] * ROW_TIE_STEP;
