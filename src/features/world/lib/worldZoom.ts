import {
  MAX_USER_ZOOM,
  MIN_USER_ZOOM,
  clampUserZoom,
  type UserZoomRange,
} from "features/farmEngine/core/userZoom";

/**
 * A player's own zoom in the world scenes [BaseScene]: a factor on the
 * world scale (4 CSS px per art pixel, 3 on phones), the farm's 0.5..1 range
 * [farmEngine/core/userZoom.ts]. Zooming in past the default is not allowed.
 */
export const WORLD_MIN_USER_ZOOM = MIN_USER_ZOOM;

/**
 * Emitted on a world scene's events with the player's new zoom, after a zoom
 * or a resize, so things held at their CSS size (speech bubbles, hints)
 * re-scale by 1 / zoom [BaseScene.rescaleWorldText].
 */
export const WORLD_USER_ZOOM_EVENT = "world-user-zoom";

/**
 * A plain wheel (a mouse notch, or a trackpad two-finger scroll) zooms the
 * world, since there is nothing to pan: the camera follows the player. A
 * Chrome notch is 100 CSS px, so three notches take the view to half. A
 * trackpad pinch (ctrl+wheel) uses the farm's livelier PINCH_ZOOM_SENSITIVITY.
 */
export const WORLD_WHEEL_ZOOM_SENSITIVITY = 0.0025;

/**
 * How far this viewport may zoom out in a scene: to WORLD_MIN_USER_ZOOM,
 * but never so far that the view is wider or taller than the map (no void
 * around it). A map that already fits the view at zoom 1 can't zoom out.
 */
export function worldUserZoomRange({
  cssWidth,
  cssHeight,
  worldScale,
  mapWidth,
  mapHeight,
}: {
  /** The canvas, in CSS px. */
  cssWidth: number;
  cssHeight: number;
  /** CSS px per art pixel at zoom 1. */
  worldScale: number;
  /** The map, in art px. */
  mapWidth: number;
  mapHeight: number;
}): UserZoomRange {
  // Visible art px at zoom u: cssWidth / (worldScale * u) <= mapWidth.
  const fitWidth = mapWidth > 0 ? cssWidth / (worldScale * mapWidth) : 1;
  const fitHeight = mapHeight > 0 ? cssHeight / (worldScale * mapHeight) : 1;
  const min = Math.min(
    MAX_USER_ZOOM,
    Math.max(WORLD_MIN_USER_ZOOM, fitWidth, fitHeight),
  );
  return { min, max: MAX_USER_ZOOM };
}

/**
 * The zoom a scene draws at: the player's remembered zoom, clamped to what
 * this scene and viewport allow, or 1 where the scene turns zoom off.
 */
export function effectiveWorldUserZoom(
  remembered: number,
  range: UserZoomRange,
  enabled = true,
): number {
  if (!enabled) return 1;
  return clampUserZoom(remembered, range);
}

/** The night light's radius is capped at this many CSS px [nightShader]. */
const NIGHT_LIGHT_MAX_RADIUS_CSS = 500;

/**
 * The night light's radius [nightShader], as a fraction of the screen's
 * short side: half of it, up to 500 CSS px, shrunk by the player's zoom so
 * it covers the same patch of world. A fraction, so it holds at any DPR.
 */
export function nightLightRadius({
  cssWidth,
  cssHeight,
  userZoom,
}: {
  cssWidth: number;
  cssHeight: number;
  userZoom: number;
}): number {
  const shortSide = Math.min(cssWidth, cssHeight);
  if (shortSide <= 0) return 0.5 * userZoom;
  return (
    (Math.min(shortSide * 0.5, NIGHT_LIGHT_MAX_RADIUS_CSS) / shortSide) *
    userZoom
  );
}
