import fs from "fs";
import path from "path";
import {
  DRAGONLING_COLOURWAYS,
  DRAGONLING_SPRITES,
  DRAGONLING_VISUALS,
} from "features/game/types/dragonlingVisuals";
import { DRAGONLING_IMAGE_SIZE, DRAGONLING_IMAGES } from "./dragonlingImage";

const ASSETS = path.join(process.cwd(), "src/assets/dragonlings");
const FALLBACK_FILE = "unknown.png";

const pairKeys = DRAGONLING_VISUALS.map(
  ({ sprite, colourway }) => `${sprite}_${colourway}`,
);

/** Width and height from a PNG's IHDR chunk. */
const pngSize = (file: string) => {
  const bytes = fs.readFileSync(path.join(ASSETS, file));
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

describe("Dragonling visuals", () => {
  it("has unique sprite ids", () => {
    expect(new Set(DRAGONLING_SPRITES).size).toBe(DRAGONLING_SPRITES.length);
  });

  it("has unique colourway ids", () => {
    expect(new Set(DRAGONLING_COLOURWAYS).size).toBe(
      DRAGONLING_COLOURWAYS.length,
    );
  });

  it("lists each sprite and colourway pair once", () => {
    expect(new Set(pairKeys).size).toBe(pairKeys.length);
  });

  it("uses every sprite and every colourway in at least one pair", () => {
    expect(new Set(DRAGONLING_VISUALS.map(({ sprite }) => sprite))).toEqual(
      new Set(DRAGONLING_SPRITES),
    );
    expect(
      new Set(DRAGONLING_VISUALS.map(({ colourway }) => colourway)),
    ).toEqual(new Set(DRAGONLING_COLOURWAYS));
  });

  it("has an image for every pair and none for anything else", () => {
    expect(Object.keys(DRAGONLING_IMAGES).sort()).toEqual([...pairKeys].sort());
  });

  it("has one file per pair, plus the fallback, and no others", () => {
    const files = fs.readdirSync(ASSETS).sort();

    expect(files).toEqual(
      [...pairKeys.map((key) => `${key}.png`), FALLBACK_FILE].sort(),
    );
  });

  it("draws every image on the same canvas", () => {
    const sizes = fs.readdirSync(ASSETS).map(pngSize);

    sizes.forEach((size) => expect(size).toEqual(DRAGONLING_IMAGE_SIZE));
  });
});
