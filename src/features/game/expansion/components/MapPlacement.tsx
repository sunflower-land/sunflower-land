export type Coordinates = {
  x: number;
  y: number;
  /**
   * Optional sub-tile pixel offset, expressed as integer source pixels (range
   * [-8, 8]). One unit = one source pixel = PIXEL_SCALE screen pixels. Applied
   * on top of the integer tile x/y for rendering only. Set by pixel-perfect
   * placement mode (see MovableComponent). Collision, AOE, adjacency, and any
   * other tile-keyed logic ignores these — they read the integer x/y.
   */
  oX?: number;
  oY?: number;
};
