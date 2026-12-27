/**
 * Regenerates fixture-catalog.json: every collectible's placement size and how
 * the Phaser farm draws it (static table / template / animated strip), plus
 * building and resource sizes. fixture.js reads it to lay out the maxed farm.
 *
 * Usage (from the repo root): node docs/phaser-farm-migration/scripts/perf/catalog.js
 *
 * It bundles a throwaway entry (written to the OS temp dir, never the repo)
 * with the esbuild that ships with vite, so the numbers come from the game's
 * own tables rather than a regex over them. Re-run it when collectibles are
 * added; the fixture only changes if the names it picks change.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const esbuild = require("esbuild");

const ROOT = path.resolve(__dirname, "../../../..");
const SRC = path.join(ROOT, "src");
const OUT = path.join(__dirname, "fixture-catalog.json");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "farm-catalog-"));
const entry = path.join(tmp, "entry.ts");
const bundle = path.join(tmp, "bundle.cjs");

fs.writeFileSync(
  entry,
  `
import { COLLECTIBLES_DIMENSIONS } from "${SRC}/features/game/types/craftables";
import { BUILDINGS_DIMENSIONS } from "${SRC}/features/game/types/buildings";
import { RESOURCE_DIMENSIONS } from "${SRC}/features/game/types/resources";
import { ITEM_DETAILS } from "${SRC}/features/game/types/images";
import { STATIC_COLLECTIBLES } from "${SRC}/features/farmEngine/entities/collectibles/staticCollectibles";
import { animatedArtFor } from "${SRC}/features/farmEngine/core/animatedArt";
import { DECORATION_TEMPLATES } from "${SRC}/features/game/types/decorations";
const collectibles: Record<string, [number, number, string]> = {};
for (const [name, d] of Object.entries(COLLECTIBLES_DIMENSIONS) as any) {
  const st = (STATIC_COLLECTIBLES as any)[name];
  const art = st?.art ?? (ITEM_DETAILS as any)[name]?.image;
  const flags =
    (st ? "s" : "") +
    ((DECORATION_TEMPLATES as any)[name] ? "t" : "") +
    (art && animatedArtFor(art) ? "a" : "");
  collectibles[name] = [d.width, d.height, flags];
}
const dims = (o: any) =>
  Object.fromEntries(Object.entries(o).map(([k, v]: any) => [k, [v.width, v.height]]));
(globalThis as any).__catalog = {
  collectibles,
  buildings: dims(BUILDINGS_DIMENSIONS),
  resources: dims(RESOURCE_DIMENSIONS),
};
`,
);

const asset = Object.fromEntries(
  [".png .gif .webp .jpg .jpeg .svg .mp3 .wav .ogg .mp4 .ttf .woff .woff2"]
    .join(" ")
    .split(" ")
    .map((ext) => [ext, "dataurl"]),
);
// Asset contents are irrelevant here; a tiny constant keeps the bundle small.
const stubAssets = {
  name: "stub-assets",
  setup(build) {
    build.onLoad(
      { filter: /\.(png|gif|webp|jpe?g|svg|mp3|wav|ogg|mp4|ttf|woff2?)$/ },
      (args) => ({
        contents: `module.exports = ${JSON.stringify(
          "ASSET/" + path.relative(SRC, args.path),
        )}`,
        loader: "js",
      }),
    );
  },
};

esbuild
  .build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile: bundle,
    tsconfig: path.join(ROOT, "tsconfig.json"),
    nodePaths: [SRC, path.join(ROOT, "node_modules")],
    loader: { ...asset, ".css": "empty" },
    plugins: [stubAssets],
    define: { "import.meta.env": "{}" },
    logLevel: "error",
  })
  .then(() => {
    // The game's modules touch window/document/localStorage at import time.
    const absorb = () =>
      new Proxy(function () {}, {
        get: (_t, key) =>
          key === Symbol.toPrimitive
            ? () => ""
            : key === "then"
              ? undefined
              : absorb(),
        apply: () => absorb(),
        construct: () => absorb(),
      });
    globalThis.window = globalThis;
    globalThis.matchMedia = () => ({ matches: false });
    globalThis.location = { search: "", hash: "", href: "http://x/" };
    globalThis.localStorage = { getItem: () => null, setItem() {} };
    globalThis.addEventListener = () => {};
    globalThis.devicePixelRatio = 2;
    globalThis.document = absorb();
    const log = console.log;
    console.log = () => {};
    require(bundle);
    console.log = log;
    const catalog = globalThis.__catalog;
    fs.writeFileSync(OUT, JSON.stringify(catalog));
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(
      `wrote ${OUT}: ${Object.keys(catalog.collectibles).length} collectibles, ` +
        `${Object.keys(catalog.buildings).length} buildings, ` +
        `${Object.keys(catalog.resources).length} resources`,
    );
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
