import type { TemperateSeasonName } from "features/game/types/game";
import type { WeatherEventName } from "features/game/types/weather";
import type { LetteringTones } from "./pixelLettering";

/** EDG32, the palette the rest of the farm's effects draw from [juice.ts]. */
export const INK = 0x181425;

export type BannerTheme = {
  title: LetteringTones;
  /** The bits it throws about, a few source px each [pixelSprites.ts]. */
  motes: string[][];
};

export type ThemeName =
  | TemperateSeasonName
  | WeatherEventName
  | "chapter"
  | "newYear"
  | "auction"
  | "loveIsland"
  | "stream";

export const CAPTION_TONES: LetteringTones = {
  light: 0xffffff,
  body: 0xffffff,
  edge: INK,
  outline: INK,
};

export const THEMES: Record<ThemeName, BannerTheme> = {
  // Blossom, sun motes, leaves and snow.
  spring: {
    title: { light: 0xffffff, body: 0xfee761, edge: 0x3e8948, outline: INK },
    motes: [
      [".pw.", "ppww", ".mp."],
      ["pp.", "mpp"],
      [".gg", "gd."],
    ],
  },
  summer: {
    title: { light: 0xffffff, body: 0xfee761, edge: 0xf77622, outline: INK },
    motes: [[".y.", "ywy", ".y."], ["yo"], ["o"]],
  },
  autumn: {
    title: { light: 0xfee761, body: 0xfeae34, edge: 0xbe4a2f, outline: INK },
    motes: [
      [".t.o", "tott", ".rt."],
      ["ot.", "rtt"],
      ["oy", "t."],
    ],
  },
  winter: {
    title: { light: 0xffffff, body: 0xc0f4ff, edge: 0x0099db, outline: INK },
    motes: [["w.w", ".b.", "w.w"], ["ww", "wb"], ["w"]],
  },
  // Confetti and stars.
  chapter: {
    title: { light: 0xffffff, body: 0xfee761, edge: 0xf77622, outline: INK },
    motes: [
      ["..y..", ".ywy.", "ywwwy", ".ywy.", "..y.."],
      ["ee", "ee"],
      ["cc.", ".cc"],
      ["gg", "g."],
      ["oyo"],
      ["p", "p", "p"],
    ],
  },
  // Confetti and starbursts.
  newYear: {
    title: { light: 0xffffff, body: 0xfee761, edge: 0xb55088, outline: INK },
    motes: [
      [".y.", "ywy", ".y."],
      ["ee", "ee"],
      ["cc.", ".cc"],
      ["gg", "g."],
      ["p", "p", "p"],
    ],
  },
  // Coins.
  auction: {
    title: { light: 0xffffff, body: 0xfee761, edge: 0xe43b44, outline: INK },
    motes: [
      [".oo.", "oyyt", "oyot", ".tt."],
      [".y.", "ywy", ".y."],
      ["yo", "ot"],
    ],
  },
  // Hearts.
  loveIsland: {
    title: { light: 0xffffff, body: 0xffc2cb, edge: 0xe43b44, outline: INK },
    motes: [
      [
        ".kk.kk.",
        "kpwkpek",
        "kwppeek",
        "kppeeek",
        ".kpeek.",
        "..kek..",
        "...k...",
      ],
      [".p.p.", "pwpee", "ppeee", ".eee.", "..e.."],
      ["p.e", "pee", ".e."],
      ["w.p", "wpp", ".p."],
    ],
  },
  // Spray.
  flood: {
    title: { light: 0xffffff, body: 0x8fd3ff, edge: 0x0099db, outline: INK },
    motes: [[".w.", "wbb", ".b."], ["wb", "bb"], ["b"], ["w"]],
  },
  heavyRains: {
    title: { light: 0xffffff, body: 0xc0cbdc, edge: 0x5a6988, outline: INK },
    motes: [[".w.", "wbb", ".b."], ["b", "b"], ["w"]],
  },
  // Torn leaves and splinters.
  tornado: {
    title: { light: 0xffffff, body: 0xc0cbdc, edge: 0x5a6988, outline: INK },
    motes: [
      ["1112", "2223"],
      [".g.", "ggd", ".d."],
      ["77", "78"],
      ["t.", "rt"],
    ],
  },
  // Chewed leaf.
  insectPlague: {
    title: { light: 0xfee761, body: 0x63c74d, edge: 0x3e8948, outline: INK },
    motes: [["gg.", "gdg", ".gd"], ["g", "d"], ["gd"]],
  },
  greatFreeze: {
    title: { light: 0xffffff, body: 0xc0f4ff, edge: 0x0099db, outline: INK },
    motes: [["w.w", ".b.", "w.w"], ["ww", "wb"], ["w"]],
  },
  // Honey and pollen.
  beeMigration: {
    title: { light: 0xffffff, body: 0xfee761, edge: 0xf77622, outline: INK },
    motes: [[".o.", "oyo", ".t."], ["y"], ["yo"]],
  },
  sunshower: {
    title: { light: 0xffffff, body: 0xfee761, edge: 0xf77622, outline: INK },
    motes: [[".y.", "ywy", ".y."], ["yo"], ["o"]],
  },
  bountifulHarvest: {
    title: { light: 0xffffff, body: 0xfee761, edge: 0x3e8948, outline: INK },
    motes: [[".gg", "gd."], [".y.", "ywy", ".y."], ["o"]],
  },
  fishFrenzy: {
    title: { light: 0xffffff, body: 0x8fd3ff, edge: 0x0099db, outline: INK },
    motes: [[".w.", "wbb", ".b."], ["wb"], ["b"]],
  },
  doubleDelivery: {
    title: { light: 0xffffff, body: 0xfee761, edge: 0xe43b44, outline: INK },
    motes: [[".oo.", "oyyt", "oyot", ".tt."], [".y.", "ywy", ".y."], ["yo"]],
  },
  // Starlight.
  fullMoon: {
    title: { light: 0xffffff, body: 0xc0cbdc, edge: 0xb55088, outline: INK },
    motes: [[".w.", "w7w", ".w."], ["w"], ["7"]],
  },
  // Sparks off the set.
  stream: {
    title: { light: 0xffffff, body: 0x8fd3ff, edge: 0x0099db, outline: INK },
    motes: [[".w.", "wcw", ".w."], ["cw"], ["c", "w"], ["w"]],
  },
};
