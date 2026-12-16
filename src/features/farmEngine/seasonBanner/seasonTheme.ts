import type Phaser from "phaser";
import type { TemperateSeasonName } from "features/game/types/game";
import type { LetteringTones } from "./pixelLettering";

/** EDG32, the palette the rest of the farm's effects draw from [juice.ts]. */
const INK = 0x181425;

export const TITLE_TONES: Record<TemperateSeasonName, LetteringTones> = {
  spring: { light: 0xffffff, body: 0xfee761, edge: 0x3e8948, outline: INK },
  summer: { light: 0xffffff, body: 0xfee761, edge: 0xf77622, outline: INK },
  autumn: { light: 0xfee761, body: 0xfeae34, edge: 0xbe4a2f, outline: INK },
  winter: { light: 0xffffff, body: 0xc0f4ff, edge: 0x0099db, outline: INK },
};

export const CAPTION_TONES: LetteringTones = {
  light: 0xffffff,
  body: 0xffffff,
  edge: INK,
  outline: INK,
};

/**
 * The bits that drift on the season's wind: blossom, sun motes, leaves and
 * snow, a few source px each. One character per pixel.
 */
const MOTE_COLORS: Record<string, string> = {
  w: "#ffffff",
  p: "#f6757a",
  m: "#b55088",
  g: "#63c74d",
  d: "#3e8948",
  y: "#fee761",
  o: "#feae34",
  t: "#f77622",
  r: "#be4a2f",
  c: "#2ce8f5",
  b: "#8fd3ff",
};

const MOTES: Record<TemperateSeasonName, string[][]> = {
  spring: [
    [".pw.", "ppww", ".mp."],
    ["pp.", "mpp"],
    [".gg", "gd."],
  ],
  summer: [[".y.", "ywy", ".y."], ["yo"], ["o"]],
  autumn: [
    [".t.o", "tott", ".rt."],
    ["ot.", "rtt"],
    ["oy", "t."],
  ],
  winter: [["w.w", ".b.", "w.w"], ["ww", "wb"], ["w"]],
};

/** Bake the season's motes once; returns their texture keys. */
export function bakeMotes(
  scene: Phaser.Scene,
  season: TemperateSeasonName,
): string[] {
  return MOTES[season].map((rows, index) => {
    const key = `season-mote|${season}|${index}`;
    if (scene.textures.exists(key)) return key;
    const canvas = document.createElement("canvas");
    canvas.width = rows[0].length;
    canvas.height = rows.length;
    const context = canvas.getContext("2d");
    rows.forEach((row, y) =>
      [...row].forEach((pixel, x) => {
        if (!context || !MOTE_COLORS[pixel]) return;
        context.fillStyle = MOTE_COLORS[pixel];
        context.fillRect(x, y, 1, 1);
      }),
    );
    scene.textures.addCanvas(key, canvas)?.setFilter(1 /* NEAREST */);
    return key;
  });
}
