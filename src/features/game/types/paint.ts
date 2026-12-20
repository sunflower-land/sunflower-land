/**
 * Paint: an item that recolours a placed collectible. Painting is cosmetic;
 * the colour lives on the placement (`PlacedItem.paint`) and the client
 * redraws the collectible's art in that paint's colour ramp.
 */
export const PAINT_COLOURS = [
  "Red",
  "Blue",
  "Green",
  "Purple",
  "Gold",
] as const;

export type PaintColour = (typeof PAINT_COLOURS)[number];

export type PaintName = `${PaintColour} Paint`;

export const PAINTS: Record<PaintName, PaintColour> = {
  "Red Paint": "Red",
  "Blue Paint": "Blue",
  "Green Paint": "Green",
  "Purple Paint": "Purple",
  "Gold Paint": "Gold",
};

export const isPaint = (name: string | undefined): name is PaintName =>
  !!name && Object.prototype.hasOwnProperty.call(PAINTS, name);
