/**
 * World memory-growth check (production art-mode build only): join the Plaza with a synthetic crowd, switch
 * scenes 6 times (Plaza -> Beach -> Plaza ... ending on Plaza), leave the
 * world (farm route), and compare heap / GL textures / Phaser textures /
 * animations / listeners at each checkpoint after a forced GC.
 *
 * Usage: PORT=4173 PROFILE=phone|desktop CROWD=600 OUT=x.json \
 *   [SWITCHES=6] [GRACE_WAIT_MS=35000] [SHEET_CACHE=dir] \
 *   NODE_PATH=<dir with playwright-core> node world-memory.js
 * Sheets come from the same disk cache as world-rig.js. Every checkpoint
 * forces three GCs over CDP before reading the heap.
 */
const path = require("path");
const fs = require("fs");
const FARM = path.join(__dirname, "../../phaser-farm-migration/scripts/perf");
const { PROFILES, findChrome, sleep, round } = require(
  path.join(FARM, "rig.js"),
);
const rigInit = require(path.join(FARM, "rig-page.js"));
const worldInit = require("./world-page.js");
const { createSheetCache } = require("./sheet-cache.js");

const PORT = process.env.PORT || "4173";
const PROFILE = process.env.PROFILE || "phone";
const CROWD = process.env.CROWD || "600";
const OUT = process.env.OUT;
const SWITCHES = Number(process.env.SWITCHES || 6);
const GRACE_WAIT_MS = Number(process.env.GRACE_WAIT_MS || 35000);

const patch = Buffer.from(
  JSON.stringify({ bumpkin: { experience: 1_000_000 } }),
).toString("base64url");
const query = new URLSearchParams({
  fixture: "new",
  patch,
  crowd: CROWD,
  layout: "cluster",
  moving: "0.5",
  unique: "0.2",
  aura: "0.1",
  pets: "0.2",
  chat: "0",
  seed: "1",
}).toString();

(async () => {
  const { chromium } = require("playwright-core");
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: [
      "--mute-audio",
      "--use-angle=metal",
      "--enable-gpu",
      "--ignore-gpu-blocklist",
      "--enable-precise-memory-info",
    ],
  });
  const context = await browser.newContext({
    ...PROFILES[PROFILE],
    serviceWorkers: "block",
  });
  const cache = createSheetCache({
    dir:
      process.env.SHEET_CACHE ||
      path.join(process.env.HOME, "phaser-perf/sheet-cache"),
    concurrency: 4,
  });
  await cache.install(context);
  await context.addInitScript(rigInit, { profile: PROFILE, musicPaused: true });
  await context.addInitScript(worldInit);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message || e)));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("HeapProfiler.enable");

  const waitFor = async (scene, expectCrowd, timeoutMs = 120000) => {
    const t0 = Date.now();
    for (;;) {
      await sleep(250);
      const s = await page
        .evaluate(() => ({
          marks: __worldRig.marks,
          p: __worldRig.players(),
        }))
        .catch(() => null);
      if (s && s.marks.sceneMs !== undefined) {
        if (!expectCrowd && !s.p.loaderBusy) return { ms: Date.now() - t0 };
        if (expectCrowd && s.marks.allSheetsMs !== undefined)
          return { ms: Date.now() - t0 };
      }
      if (Date.now() - t0 > timeoutMs)
        return { ms: Date.now() - t0, timeout: true, state: s };
    }
  };

  const measure = async (label) => {
    await sleep(3000);
    for (let i = 0; i < 3; i++) {
      await cdp.send("HeapProfiler.collectGarbage");
      await sleep(300);
    }
    const usage = await cdp.send("Runtime.getHeapUsage");
    const { metrics } = await cdp.send("Performance.getMetrics");
    const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
    const snap = await page.evaluate(() => {
      const s = __rig.snapshot(false);
      const scene = window.__worldScene;
      const game = window.__worldGame;
      const gl = (s.gl || []).map((g) => ({
        game: g.isGameCanvas,
        lost: g.contextLost,
        textures: g.textures,
        textureMb: Math.round((g.textureBytes / 1048576) * 10) / 10,
      }));
      return {
        scene: scene ? scene.scene.key : null,
        gl,
        glTexturesTotal: gl.reduce((a, g) => a + (g.textures || 0), 0),
        glTextureMbTotal:
          Math.round(gl.reduce((a, g) => a + (g.textureMb || 0), 0) * 10) / 10,
        phaserTextureKeys: s.phaserTextures ? s.phaserTextures.keys : null,
        phaserTextureMb: s.phaserTextures
          ? Math.round((s.phaserTextures.bytes / 1048576) * 10) / 10
          : null,
        bumpkinTextureKeys: game
          ? Object.values(game.textures.list).filter((t) => {
              const src = t.source && t.source[0];
              return (
                src &&
                src.height === 64 &&
                src.width % 96 === 0 &&
                src.width >= 96 * 8
              );
            }).length
          : null,
        globalAnims: s.phaser ? s.phaser.globalAnims : null,
        emitters: s.phaser ? s.phaser.emitters : null,
        displayList: s.displayList ? s.displayList.total : null,
        players:
          scene && scene.playerEntities
            ? Object.keys(scene.playerEntities).length
            : null,
        domListeners: s.domListeners ? s.domListeners.live : null,
        domNodes: s.domNodes,
        canvases: s.canvases,
      };
    });
    const row = {
      label,
      heapUsedMb: round(usage.usedSize / 1048576, 2),
      jsEventListeners: m.JSEventListeners,
      nodes: m.Nodes,
      ...snap,
    };
    console.log(JSON.stringify(row));
    return row;
  };

  const rows = [];
  const legs = [];
  await page.goto(`http://localhost:${PORT}/?${query}#/world/plaza`, {
    waitUntil: "domcontentloaded",
    timeout: 120000,
  });
  legs.push({ leg: "join plaza", ...(await waitFor("plaza", true, 240000)) });
  rows.push(await measure("joined plaza"));

  let target = "beach";
  for (let i = 1; i <= SWITCHES; i++) {
    await page.evaluate((s) => {
      __worldRig.startWatch(s);
      location.hash = `#/world/${s}`;
    }, target);
    const leg = await waitFor(target, target === "plaza");
    legs.push({ leg: `switch ${i} -> ${target}`, ...leg });
    await page.evaluate(() => __worldRig.stopWatch());
    if (target === "plaza")
      rows.push(await measure(`after switch ${i} (plaza)`));
    else await sleep(1500);
    target = target === "beach" ? "plaza" : "beach";
  }

  await page.evaluate(() => {
    location.hash = "#/";
  });
  await sleep(2000);
  rows.push(await measure("left world (+5 s)"));
  await sleep(GRACE_WAIT_MS);
  rows.push(await measure(`left world (+${5 + GRACE_WAIT_MS / 1000} s)`));

  const out = {
    meta: {
      port: PORT,
      profile: PROFILE,
      crowd: CROWD,
      switches: SWITCHES,
      startedAt: new Date().toISOString(),
      browser: browser.version(),
    },
    legs,
    rows,
    errors: [...new Set(errors)].slice(0, 20),
  };
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(legs));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
