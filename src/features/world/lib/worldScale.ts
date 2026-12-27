/**
 * The default CSS px per art pixel. Camera zoom also includes the canvas
 * render scale so the visible area does not depend on device pixel ratio.
 */
export function worldScaleForViewport(cssWidth: number): number {
  return cssWidth < 500 ? 3 : 4;
}

/** Fit maps sized for Full HD to larger viewports, keeping smaller maps centred. */
export function fittedWorldScale({
  cssWidth,
  cssHeight,
  mapWidth,
  mapHeight,
}: {
  cssWidth: number;
  cssHeight: number;
  mapWidth: number;
  mapHeight: number;
}): number {
  const base = worldScaleForViewport(cssWidth);
  if (cssWidth < 500 || mapWidth * base < 1920 || mapHeight * base < 1080) {
    return base;
  }

  const fit = Math.max(cssWidth / mapWidth, cssHeight / mapHeight);
  // Keep the Full HD vertical field of view when fitting a wider screen.
  const verticalLimit = (cssHeight / 1080) * base;
  return Math.max(base, Math.min(fit, verticalLimit));
}

/**
 * Where the camera's viewport starts so a map smaller than the canvas sits
 * in the middle of it. In buffer px, on whole pixels.
 */
export function centredViewportOffset({
  canvasWidth,
  canvasHeight,
  worldWidth,
  worldHeight,
  zoom,
}: {
  canvasWidth: number;
  canvasHeight: number;
  worldWidth: number;
  worldHeight: number;
  zoom: number;
}): { x: number; y: number } {
  return {
    x: Math.max(0, Math.floor((canvasWidth - worldWidth * zoom) / 2)),
    y: Math.max(0, Math.floor((canvasHeight - worldHeight * zoom) / 2)),
  };
}
