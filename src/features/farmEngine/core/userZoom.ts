/**
 * The maths of a player's own zoom, shared by the farm camera [camera.ts]
 * and the world scenes [world/lib/WorldZoomInput.ts]. The zoom is a factor
 * on each surface's base magnification: 1 is the default view, smaller shows
 * more. Pure, so it is unit tested; the Phaser wiring lives with each camera.
 */

export type UserZoomRange = { min: number; max: number };

/** [ZoomProvider] the DOM farm's pinch range. */
export const MIN_USER_ZOOM = 0.5;
export const MAX_USER_ZOOM = 1;
const DEFAULT_RANGE: UserZoomRange = { min: MIN_USER_ZOOM, max: MAX_USER_ZOOM };

/** Multiplicative pinch feel: zoom *= exp(-delta * this). */
export const PINCH_ZOOM_SENSITIVITY = 0.01;
/** Time constant of the eased wheel zoom (63% of the way per this many ms). */
export const ZOOM_EASE_MS = 55;
/**
 * Two fingers count as a pinch only once the distance between them changes
 * by this much (CSS px). Rapid taps with alternating fingers overlap for a
 * moment, and treating that as a pinch zoomed the view on every jitter.
 */
export const PINCH_DEAD_ZONE_CSS_PX = 16;
/** WheelEvent.DOM_DELTA_LINE (Firefox mouse wheels): CSS px per line. */
export const WHEEL_LINE_CSS_PX = 33;
/** An eased zoom this close to its target lands on it. */
const ZOOM_SNAP = 0.002;

export function clampUserZoom(
  zoom: number,
  range: UserZoomRange = DEFAULT_RANGE,
): number {
  return Math.min(range.max, Math.max(range.min, zoom));
}

/** Where a wheel step sends the zoom: positive deltas zoom out. */
export function wheelZoomTarget({
  from,
  deltaCssPx,
  sensitivity,
  range = DEFAULT_RANGE,
}: {
  from: number;
  deltaCssPx: number;
  sensitivity: number;
  range?: UserZoomRange;
}): number {
  return clampUserZoom(from * Math.exp(-deltaCssPx * sensitivity), range);
}

/**
 * One frame of the eased zoom: an exponential approach (frame-rate
 * independent) that lands exactly on the target once close to it.
 */
export function easeUserZoom(
  current: number,
  target: number,
  deltaMs: number,
): number {
  const remaining = target - current;
  if (Math.abs(remaining) < ZOOM_SNAP) return target;
  return current + remaining * (1 - Math.exp(-deltaMs / ZOOM_EASE_MS));
}

/** The finger gap has changed enough for two touches to be a pinch. */
export function pinchClearedDeadZone(
  startDistance: number,
  distance: number,
  deadZone: number,
): boolean {
  return Math.abs(distance - startDistance) >= deadZone;
}

/** A pinch zooms by the ratio of the finger gap to the gap it began at. */
export function pinchUserZoom({
  startZoom,
  startDistance,
  distance,
  range = DEFAULT_RANGE,
}: {
  startZoom: number;
  startDistance: number;
  distance: number;
  range?: UserZoomRange;
}): number {
  if (startDistance <= 0) return startZoom;
  return clampUserZoom(startZoom * (distance / startDistance), range);
}

/**
 * A wheel delta in CSS px. Lines (Firefox) and pages need converting, or a
 * Firefox wheel notch moved the view 3 px.
 */
export function wheelDeltaCssPx(
  delta: number,
  deltaMode: number,
  pageCssPx: number,
): number {
  const unit =
    deltaMode === 1 ? WHEEL_LINE_CSS_PX : deltaMode === 2 ? pageCssPx : 1;
  return delta * unit;
}
