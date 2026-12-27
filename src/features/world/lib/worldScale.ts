/**
 * How many CSS px one art pixel covers in the world scenes. The camera zoom
 * is this times the canvas render scale (its device pixel ratio), so the
 * visible area of the world stays what it was when the canvas was drawn at
 * CSS size and the camera zoomed 3 or 4.
 */
export function worldScaleForViewport(cssWidth: number): number {
  return cssWidth < 500 ? 3 : 4;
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
