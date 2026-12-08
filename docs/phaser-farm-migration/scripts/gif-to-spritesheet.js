/**
 * GIF -> spritesheet converter for the Phaser farm.
 *
 * The DOM farm renders animated GIFs directly in <img> tags; Phaser can't
 * animate a GIF, so the engine showed their first frame only. This decodes
 * every GIF the farm renders into a VERTICAL strip PNG (sharp/libvips reads
 * animated GIFs as stacked, fully-composed frames — exactly the layout
 * Phaser's spritesheet parser walks) and writes a typed manifest keyed by the
 * original art URL, so renderers can swap an Image for a looping Sprite.
 *
 * Usage:
 *   node docs/phaser-farm-migration/scripts/gif-to-spritesheet.js [--force]
 *
 * Outputs:
 *   src/assets/animations/<name>.png          (vertical strips, committed)
 *   src/features/farmEngine/core/animatedArt.ts   (GENERATED manifest)
 *
 * CDN sources are downloaded and their strips stored locally too — the art
 * team can move the strips onto the CDN later and only the manifest's import
 * lines change.
 *
 * Besides GIFs this also converts ANIMATED WEBPS (sharp reads both):
 *   - every animated webp under src/assets/sfts/pets/ (common pet art), and
 *   - per-token CDN art for the buds + pet NFTs a farm export places
 *     (TOKEN_FIXTURE=<path to an exported farm JSON>; skipped when unset)
 *     (bud images/<id>.webp, pet sleepings/<id>_animated.webp), keyed under
 *     BOTH the mainnet and testnet URL so lookups match either network.
 * These strips live in src/assets/animations/ until they migrate to the
 * Images repo.
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const REPO = path.resolve(__dirname, "../../..");
const OUT_DIR = path.join(REPO, "src/assets/animations");
const MANIFEST = path.join(REPO, "src/features/farmEngine/core/animatedArt.ts");
const CDN_BASE = "https://sunflower-land.com/testnet-assets";

/**
 * Local GIFs the farm renders. `import` is the path the app imports the GIF
 * by, so the manifest can key on the identical module value in dev and prod.
 */
const LOCAL = [
  "assets/sfts/fountain.gif",
  "assets/sfts/beaver.gif",
  "assets/sfts/apprentice_beaver.gif",
  "assets/sfts/construction_beaver.gif",
  "assets/sfts/kuebiko.gif",
  "assets/sfts/tunnel_mole.gif",
  "assets/sfts/rocky_mole.gif",
  "assets/sfts/nugget.gif",
  "assets/sfts/wood_nymph_wendy.gif",
  "assets/sfts/cabbage_boy.gif",
  "assets/sfts/cabbage_girl.gif",
  "assets/sfts/peeled_potato.gif",
  "assets/sfts/ladybug.gif",
  "assets/sfts/black_bear.gif",
  "assets/sfts/obie.gif",
  "assets/sfts/maximus.gif",
  "assets/sfts/tomato_clown.gif",
  "assets/sfts/lab_grown_carrot.gif",
  "assets/sfts/lab_grown_pumpkin.gif",
  "assets/sfts/lab_grown_radish.gif",
  "assets/sfts/victoria_sisters.gif",
  "assets/sfts/maneki_neko.gif",
  "assets/sfts/heart_of_davy_jones.gif",
  "assets/sfts/pablo_bunny.gif",
  "assets/sfts/sapo_docuras.gif",
  "assets/sfts/sapo_travessura.gif",
  "assets/sfts/reveling_lemon.gif",
  "assets/sfts/easter/easter_bunny.gif",
  "assets/decorations/snowglobe.gif",
  // [FishermanNPC.tsx] the treasure-map sparkle on the wharf.
  "assets/decorations/sparkle.gif",
  "assets/decorations/banners/spring_banner.gif",
  "assets/decorations/banners/winds-of-change_banner_loop.gif",
  "assets/decorations/isle_boat.gif",
  "assets/events/golden_crop/golden_crop.gif",
];

/**
 * CDN GIFs referenced by the farm engine (resolved from the SUNNYSIDE keys the
 * engine actually uses). `key` is the SUNNYSIDE path the manifest re-derives.
 */
const REMOTE = [
  { key: "building.smoke", path: "/buildings/smoke.gif" },
  { key: "fx.sparkle", path: "/fx/sparkle2.gif" },
  { key: "land.pontoon", path: "/land/levels/pontoon.gif" },
  { key: "npcs.artisianDoing", path: "/npcs/artisian_doing.gif" },
  { key: "npcs.artisian", path: "/npcs/artisian.gif" },
  { key: "npcs.chef_doing", path: "/npcs/chef_doing.gif" },
  { key: "npcs.chef", path: "/npcs/chef.gif" },
  { key: "npcs.firePit_npcDoing", path: "/npcs/cook_doing.gif" },
  { key: "npcs.firePit_npc", path: "/npcs/cook.gif" },
  { key: "npcs.goblin_chef_doing", path: "/npcs/goblin_chef_doing.gif" },
  { key: "npcs.goblin_chef", path: "/npcs/goblin_chef.gif" },
  { key: "npcs.goblinSnorkling", path: "/npcs/goblin_snorkling.gif" },
  // 63 frames of 96x64 (4032px): the largest strip we ship, but it fits a
  // mobile GPU, and the DOM swims him.
  { key: "npcs.goblin_swimming", path: "/npcs/goblin_swimming.gif" },
  { key: "npcs.fishMarket_npc_doing", path: "/npcs/neville_doing.gif" },
  { key: "npcs.smoothieChefMaking", path: "/npcs/smoothie_making.gif" },
  { key: "npcs.smoothieChef", path: "/npcs/smoothie.gif" },
  { key: "npcs.swimmer", path: "/npcs/swimmer.gif" },
  // Ocean cast [WaterDecorLayer].
  { key: "npcs.swimmer2", path: "/npcs/swimmer2.webp" },
  { key: "npcs.swimmer3", path: "/npcs/swimmer3.webp" },
  { key: "npcs.swimmer4", path: "/npcs/swimmer4.webp" },
  { key: "npcs.frozen_swimmer", path: "/npcs/winter_swimmer.webp" },
  {
    key: "decorations.frozen_cossies",
    path: "/decorations/frozen_cossies.webp",
  },
  { key: "decorations.cossies2", path: "/decorations/cossies2.webp" },
  { key: "decorations.cossies3", path: "/decorations/cossies3.webp" },
  { key: "decorations.cossies4", path: "/decorations/cossies4.webp" },
  // Collectibles drawn from CDN art [CollectibleRenderer].
  {
    key: "decorations.mermaidFountain",
    path: "/decorations/mermaid_fountain.webp",
  },
  { key: "sfts.easterBush", path: "/sfts/easter_bush.gif" },
  // Market and Workbench keepers [BuildingRenderer].
  { key: "npcs.betty", path: "/npcs/betty.gif" },
  { key: "npcs.blacksmith_npc", path: "/npcs/blacksmith.gif" },
  // Animal-house animals [AnimalHouseRenderer] — the states the DOM animates.
  { key: "animals.chickenIdle", path: "/animals/chickens/idle_chicken.gif" },
  {
    key: "animals.chickenAsleep",
    path: "/animals/chickens/sleeping_chicken.gif",
  },
  { key: "animals.chickenReady", path: "/animals/chickens/ready.webp" },
];

/**
 * GIFs deliberately NOT converted — the engine already animates these from a
 * purpose-built sheet the art team ships, which beats a GIF decode.
 */
const EXCLUDED = new Set([
  "assets/sfts/squirrel_monkey.gif", // SHEET_COLLECTIBLES (squirrel_monkey_sheet)
  "assets/sfts/tomato_bombard.gif", // CLICK_SHEETS (idle + click burst sheets)
  // Modal-only cutscene (Observatory.tsx plays it in a React modal, never
  // in-world) — 515 frames of 400x225: as a strip it's 176MB decoded and
  // taller than any GPU's max texture size.
  "assets/sfts/mom/mom_observatory_animation.webp",
]);

/**
 * Refuse to emit a strip a GPU can't hold: mobile max-texture-size floors at
 * 4096, and just DECODING a bigger PNG can kill a mobile WebKit tab. Sources
 * that trip this are cutscene-grade and need EXCLUDED + purpose-built art.
 */
const MAX_SHEET_DIM = 4096;

/** `assets/sfts/fountain.gif` -> `sfts_fountain`; `/npcs/cook.gif` -> `npcs_cook`. */
const sheetName = (source) =>
  source
    .replace(/^assets\//, "")
    .replace(/^\//, "")
    .replace(/\.(gif|webp)$/, "")
    .replace(/[/]/g, "_");

/**
 * Animated webps under a tree: a RIFF container with an ANIM chunk, or GIF
 * data saved under a .webp name (the Teeth Toy) — the browser sniffs and
 * animates both. Static GIF data is dropped after decoding [convert].
 */
const findAnimatedWebps = (dir) => {
  const out = [];
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      // never rescan the converter's own output
      if (entry.isDirectory() && entry.name === "animations") continue;
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".webp")) {
        const head = Buffer.alloc(400);
        const fd = fs.openSync(full, "r");
        fs.readSync(fd, head, 0, 400, 0);
        fs.closeSync(fd);
        if (head.includes("ANIM") || head.subarray(0, 4).toString() === "GIF8")
          out.push(path.relative(path.join(REPO, "src"), full));
      }
    }
  };
  walk(dir);
  return out.sort();
};

/**
 * Per-token CDN art for the ids a farm export places (TOKEN_FIXTURE, a local
 * file outside the repo: exports hold account data). The FULL collections
 * are baked in the Images repo; these cover one farm. Each id is keyed under
 * both network domains.
 */
const tokenSources = () => {
  if (!process.env.TOKEN_FIXTURE) return [];
  const fixture = JSON.parse(
    fs.readFileSync(process.env.TOKEN_FIXTURE, "utf8"),
  );
  const sources = [];
  for (const id of Object.keys(fixture.buds ?? {})) {
    sources.push({
      name: `buds_${id}`,
      download: `https://testnet-buds.sunflower-land.com/images/${id}.webp`,
      keys: [
        `https://buds.sunflower-land.com/images/${id}.webp`,
        `https://testnet-buds.sunflower-land.com/images/${id}.webp`,
      ],
    });
  }
  for (const id of Object.keys(fixture.pets?.nfts ?? {})) {
    sources.push({
      name: `pets_sleepings_${id}`,
      download: `https://testnet-pets.sunflower-land.com/sleepings/${id}_animated.webp`,
      keys: [
        `https://pets.sunflower-land.com/sleepings/${id}_animated.webp`,
        `https://testnet-pets.sunflower-land.com/sleepings/${id}_animated.webp`,
      ],
    });
  }
  return sources;
};

/**
 * Nominal frameRate for the animation — the median delay. This alone is what
 * the manifest used to carry, which silently retimed any art whose frames
 * don't all hold for the same length: Fat Chicken's [70,70,140,280,70] (630ms
 * a loop) collapsed to 14fps and ran 350ms, losing its long pose and playing
 * ~1.8x too fast, while El Pollo Veloz's median pushed it too slow. Phaser
 * keeps the frameRate as the fallback tick and honours a per-frame `duration`
 * as that frame's absolute tick, so `delaysOf` below preserves the real
 * timing and this stays the baseline.
 */
/**
 * Browsers play a GIF/WebP frame delay of 10ms or less (0 included) as 100ms,
 * so art authored with near-zero delays doesn't strobe. Mirror that.
 */
const browserDelay = (delay) => (delay > 10 ? delay : 100);

const frameRateOf = (delays) => {
  const valid = (delays ?? []).map(browserDelay);
  if (!valid.length) return 10;
  const sorted = [...valid].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  // Exact, not rounded: a 400ms GIF rounded to 3fps ran 20% fast.
  return Math.round((1000 / median) * 1000) / 1000;
};

/**
 * Per-frame delays in ms, but only when they actually vary — uniform art is
 * fully described by its (exact) frameRate and doesn't need the array.
 */
const delaysOf = (delays) => {
  const list = (delays ?? []).map(browserDelay);
  if (list.length < 2) return undefined;
  return new Set(list).size > 1 ? list : undefined;
};

/** Converts to a strip PNG, or returns null when the strip would be GPU-hostile. */
async function convert(buffer, name) {
  const image = sharp(buffer, { animated: true });
  const meta = await image.metadata();
  const frames = meta.pages ?? 1;
  const frameHeight = meta.pageHeight ?? meta.height;
  const outFile = path.join(OUT_DIR, `${name}.png`);
  // A still image (e.g. single-frame GIF data in a .webp) needs no strip.
  if (frames <= 1) return null;
  if (meta.width > MAX_SHEET_DIM || frameHeight * frames > MAX_SHEET_DIM) {
    // Drop any stale oversized strip a previous run emitted.
    if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
    return null;
  }
  // animated:true already yields the stacked vertical strip.
  await image.png().toFile(outFile);
  return {
    name,
    frameWidth: meta.width,
    frameHeight,
    frames,
    fps: frameRateOf(meta.delay),
    delays: delaysOf(meta.delay),
  };
}

/**
 * Drift guard: every GIF that ITEM_DETAILS renders should be in LOCAL, or the
 * farm silently falls back to a still first frame when someone adds new art.
 */
function reportUncoveredArt() {
  const images = fs.readFileSync(
    path.join(REPO, "src/features/game/types/images.ts"),
    "utf8",
  );
  const covered = new Set([...LOCAL, ...EXCLUDED]);
  const missing = [...images.matchAll(/from\s+"(assets\/[^"]+\.gif)"/g)]
    .map((m) => m[1])
    .filter((asset) => !covered.has(asset));
  if (missing.length) {
    console.log(
      `\nWARNING: ${missing.length} GIF(s) rendered by ITEM_DETAILS are not in LOCAL — they will render as a still frame:\n  ` +
        [...new Set(missing)].join("\n  "),
    );
  }
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const localEntries = [];
  const remoteEntries = [];
  const skipped = [];

  for (const source of LOCAL) {
    const file = path.join(REPO, "src", source);
    if (!fs.existsSync(file)) {
      skipped.push(`${source} (missing)`);
      continue;
    }
    const result = await convert(fs.readFileSync(file), sheetName(source));
    if (!result) {
      skipped.push(
        `${source} (strip exceeds ${MAX_SHEET_DIM}px — add to EXCLUDED)`,
      );
      continue;
    }
    localEntries.push({ ...result, import: source });
    console.log(
      `local  ${source} -> ${result.name}.png (${result.frames}f ${result.frameWidth}x${result.frameHeight} @${result.fps}fps)`,
    );
  }

  // Every animated webp the app bundles, keyed by its import module like the
  // gifs — pets, mutant chickens, flags, animated SFTs, oil/lava effects...
  for (const source of findAnimatedWebps(path.join(REPO, "src/assets"))) {
    if (EXCLUDED.has(source)) continue;
    const result = await convert(
      fs.readFileSync(path.join(REPO, "src", source)),
      sheetName(source),
    );
    if (!result) {
      skipped.push(
        `${source} (strip exceeds ${MAX_SHEET_DIM}px — add to EXCLUDED)`,
      );
      continue;
    }
    localEntries.push({ ...result, import: source });
    console.log(
      `local  ${source} -> ${result.name}.png (${result.frames}f ${result.frameWidth}x${result.frameHeight} @${result.fps}fps)`,
    );
  }

  // Per-token CDN art (buds, pet sleepings) for TOKEN_FIXTURE.
  const tokenEntries = [];
  for (const { name, download, keys } of tokenSources()) {
    const response = await fetch(download);
    if (!response.ok) {
      skipped.push(`${download} (HTTP ${response.status})`);
      continue;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const meta = await sharp(buffer, { animated: true }).metadata();
    if ((meta.pages ?? 1) <= 1) {
      skipped.push(`${download} (static, no conversion needed)`);
      continue;
    }
    const result = await convert(buffer, name);
    if (!result) {
      skipped.push(`${download} (strip exceeds ${MAX_SHEET_DIM}px)`);
      continue;
    }
    tokenEntries.push({ ...result, keys });
    console.log(
      `token  ${download} -> ${result.name}.png (${result.frames}f ${result.frameWidth}x${result.frameHeight} @${result.fps}fps)`,
    );
  }

  const convertedByPath = new Map();
  for (const { key, path: remotePath } of REMOTE) {
    // Several SUNNYSIDE keys can point at one file (chef/goblin_chef) — decode
    // once, then map every key at it.
    if (convertedByPath.has(remotePath)) {
      remoteEntries.push({
        ...convertedByPath.get(remotePath),
        key,
        cdnPath: remotePath,
      });
      continue;
    }
    const url = `${CDN_BASE}${remotePath}`;
    const response = await fetch(url);
    if (!response.ok) {
      skipped.push(`${url} (HTTP ${response.status})`);
      continue;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const result = await convert(buffer, sheetName(remotePath));
    if (!result) {
      skipped.push(`${url} (strip exceeds ${MAX_SHEET_DIM}px)`);
      continue;
    }
    convertedByPath.set(remotePath, result);
    remoteEntries.push({ ...result, key, cdnPath: remotePath });
    console.log(
      `remote ${remotePath} -> ${result.name}.png (${result.frames}f ${result.frameWidth}x${result.frameHeight} @${result.fps}fps)`,
    );
  }

  // ---- manifest -----------------------------------------------------------
  // Two SUNNYSIDE keys can share one sheet — emit each import once.
  const importLines = [
    ...new Set([
      ...localEntries.map(
        (e) => `import ${varName(e.name)} from "${sheetName2Asset(e)}";`,
      ),
      ...remoteEntries.map(
        (e) =>
          `import ${varName(e.name)} from "assets/animations/${e.name}.png";`,
      ),
      ...tokenEntries.map(
        (e) =>
          `import ${varName(e.name)} from "assets/animations/${e.name}.png";`,
      ),
    ]),
  ];
  const sourceImports = localEntries.map(
    (e) => `import ${varName(e.name)}Gif from "${e.import}";`,
  );

  const entryLine = (e, keyExpr) =>
    `  [${keyExpr}, { sheet: ${varName(e.name)}, frameWidth: ${e.frameWidth}, frameHeight: ${e.frameHeight}, frames: ${e.frames}, fps: ${e.fps}${e.delays ? `, delays: [${e.delays.join(", ")}]` : ""} }],`;

  const body = `/**
 * GENERATED by docs/phaser-farm-migration/scripts/gif-to-spritesheet.js —
 * do not edit by hand; re-run the script to refresh.
 *
 * Maps every animated-GIF art URL the farm renders to its converted vertical
 * strip. The DOM shows these GIFs in <img> tags; Phaser plays the strip
 * instead, so the engine animates what the DOM animates.
 */
import { CONFIG } from "lib/config";
${sourceImports.join("\n")}
${importLines.join("\n")}

export type AnimatedArt = {
  sheet: string;
  frameWidth: number;
  frameHeight: number;
  frames: number;
  /** Nominal rate (median delay) — the tick for any frame without a delay. */
  fps: number;
  /**
   * Per-frame hold times in ms, present only when the source's frames don't
   * all hold for the same length. Phaser treats a frame's \`duration\` as its
   * absolute tick, so this reproduces the GIF/WebP timing exactly instead of
   * flattening it to one rate.
   */
  delays?: number[];
};

/** Keyed by the ORIGINAL art URL, so lookups work wherever art is resolved. */
export const ANIMATED_ART: Record<string, AnimatedArt> = Object.fromEntries([
${localEntries.map((e) => entryLine(e, `${varName(e.name)}Gif`)).join("\n")}
${remoteEntries
  .map((e) => entryLine(e, `\`\${CONFIG.PROTECTED_IMAGE_URL}${e.cdnPath}\``))
  .join("\n")}
${tokenEntries
  .flatMap((e) => e.keys.map((k) => entryLine(e, JSON.stringify(k))))
  .join("\n")}
]);

/** The converted strip for an art URL, when one exists. */
export const animatedArtFor = (url: string | undefined): AnimatedArt | undefined =>
  url ? ANIMATED_ART[url] : undefined;
`;

  // The manifest is linted like any other source file, and one entry per line
  // blows past the print width — format it here so a regenerate never leaves
  // the tree failing `yarn lint`.
  let formatted = body;
  try {
    const prettier = require("prettier");
    const config = (await prettier.resolveConfig(MANIFEST)) ?? {};
    formatted = await prettier.format(body, { ...config, filepath: MANIFEST });
  } catch (error) {
    console.log(
      `\nWARNING: could not prettier-format the manifest: ${error.message}`,
    );
  }
  fs.writeFileSync(MANIFEST, formatted);
  console.log(
    `\n${localEntries.length} local + ${remoteEntries.length} remote + ${tokenEntries.length} token -> ${OUT_DIR}`,
  );
  if (skipped.length) console.log("skipped:\n  " + skipped.join("\n  "));
  reportUncoveredArt();
})().catch((error) => {
  console.error("FATAL:", error.message);
  process.exit(1);
});

function varName(name) {
  return name.replace(/[^a-zA-Z0-9]+(.)?/g, (_, c) =>
    c ? c.toUpperCase() : "",
  );
}
function sheetName2Asset(entry) {
  return `assets/animations/${entry.name}.png`;
}
