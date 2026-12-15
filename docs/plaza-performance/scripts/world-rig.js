/**
 * World (Plaza) perf rig: boots a world scene of a PRODUCTION art-mode build
 * with a synthetic crowd (`?crowd=N`, src/features/world/dev/) and records,
 * per run, what the scene holds and what it costs per frame.
 *
 *   node world-rig.js [--profile phone|desktop] [--crowd 50|150|300|600]
 *                     [--layout spread|cluster] [--moving 0.5] [--unique 1]
 *                     [--aura 0.1] [--pets 0.2] [--chat 0] [--seed 1]
 *                     [--scene plaza] [--switch-to beach]
 *                     [--scenarios rest,walk,switch] [--duration 20]
 *                     [--runs N] [--out file.json] [--baseline file.json]
 *                     [--label name] [--url http://localhost:4173/]
 *                     [--cpu <rate>] [--screenshot file.png]
 *                     [--user-zoom min|<0.5..1>]
 *                     [--join-timeout 120] [--sheets cache|network]
 *                     [--profile-scenarios rest,walk] [--cpuprofile-dir d]
 *                     [--sheet-cache <dir>] [--sheet-concurrency 4]
 *   node world-rig.js compare <baseline.json> <probe.json>
 *
 * Reuses the farm rig (docs/phaser-farm-migration/scripts/perf/): its device
 * profiles, Chromium lookup, page instrumentation (rig-page.js: WebGL
 * wrappers, rAF frame recorder, Phaser snapshot), stats and compare. The
 * world-specific page half is world-page.js.
 *
 * What one run does:
 *   1. join: navigate to `?fixture=new&patch=<level>&crowd=...#/world/<scene>`
 *      and timestamp, from navigation start, when the scene runs, the crowd is
 *      in the room state, every player exists, 90% / 100% of players show their
 *      real sprite sheet, and the loader goes idle. Then wait for textures and
 *      the display list to stop changing (4 s, capped) plus 2 s.
 *   2. static snapshot: canvas, GL context, live GL textures and bytes, Phaser
 *      textures, display list walk, sprite-sheet requests.
 *   3. timed scenarios, --duration seconds each:
 *        rest    no input
 *        walk    hold arrow keys: right, down, left, up (a quarter each)
 *        switch  <scene> -> --switch-to -> <scene>, timing each leg until the
 *                crowd's sheets are all back; frames recorded throughout
 *      rAF frame times, GL calls per frame, JS heap per frame (allocation
 *      estimate), CDP Performance.getMetrics deltas, process CPU, long tasks.
 *
 * Sprite sheets: `--sheets cache` (default) serves Bumpkin and pet sheets from
 * a disk cache filled politely on first use (sheet-cache.js), so runs are
 * repeatable and measure rendering; join times then exclude network time.
 * `--sheets network` lets the page fetch them itself.
 *
 * Production build only, served by the farm rig's serve.js on localhost (the
 * animation service only answers CORS for http://localhost:4173). One
 * headless browser at a time.
 */
const os = require("os");
const fs = require("fs");
const path = require("path");

const FARM = path.join(__dirname, "../../phaser-farm-migration/scripts/perf");
const {
  PROFILES,
  findChrome,
  summarise,
  compare,
  parseArgs,
  sleep,
  round,
  dist,
  frameStats,
  heapSawtooth,
  aggregateAllocations,
} = require(path.join(FARM, "rig.js"));
const { aggregateCpu } = require("./cpu-profile.js");
const rigInit = require(path.join(FARM, "rig-page.js"));
const worldInit = require("./world-page.js");
const { createSheetCache } = require("./sheet-cache.js");

const SCENARIOS = ["rest", "walk", "switch"];

/** Base64url JSON patch: a high-level Bumpkin so every scene is open. */
const LEVEL_PATCH = Buffer.from(
  JSON.stringify({ bumpkin: { experience: 1_000_000 } }),
).toString("base64url");

function crowdQuery(options) {
  const params = new URLSearchParams({
    fixture: "new",
    patch: LEVEL_PATCH,
    crowd: String(options.crowd),
    layout: options.layout,
    moving: String(options.moving),
    unique: String(options.unique),
    aura: String(options.aura),
    pets: String(options.pets),
    chat: String(options.chat),
    seed: String(options.seed),
  });
  return params.toString();
}

async function runOnce(options, runIndex) {
  const { chromium } = require("playwright-core");
  const profile = PROFILES[options.profile];
  const durationMs = options.duration * 1000;
  const log = (...parts) =>
    console.error(`[run ${runIndex + 1}/${options.runs}]`, ...parts);

  const chromeArgs = [
    "--mute-audio",
    "--use-angle=metal",
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--enable-precise-memory-info",
  ];
  const executablePath = findChrome();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: chromeArgs,
  });
  const target = `${options.url}?${crowdQuery(options)}#/world/${options.scene}`;
  const result = {
    meta: {
      startedAt: new Date().toISOString(),
      profile: options.profile,
      probe: options.label,
      crowd: options.crowd,
      layout: options.layout,
      moving: options.moving,
      unique: options.unique,
      aura: options.aura,
      pets: options.pets,
      scene: options.scene,
      durationSeconds: options.duration,
      url: target.replace(/patch=[^&]+/, "patch=..."),
      chromeArgs,
      chrome: executablePath || "(playwright default)",
      browserVersion: browser.version(),
      cpuThrottle: options.cpu,
      contextOptions: profile,
      host: `${os.platform()} ${os.release()} ${os.arch()}, ${os.cpus()[0].model}, ${os.cpus().length} cores`,
      loadAverage: os.loadavg().map((x) => round(x, 2)),
    },
  };

  try {
    const context = await browser.newContext({
      ...profile,
      serviceWorkers: "block",
    });
    const browserCdp = await browser.newBrowserCDPSession();
    const sheetCache =
      options.sheets === "cache"
        ? createSheetCache({
            dir: options.sheetCache,
            concurrency: options.sheetConcurrency,
          })
        : null;
    if (sheetCache) await sheetCache.install(context);
    result.meta.sheets = options.sheets;
    await context.addInitScript(rigInit, {
      profile: options.profile,
      musicPaused: true,
    });
    await context.addInitScript(worldInit);

    const problems = new Map();
    const note = (kind, text) => {
      const key = `${kind}: ${String(text).slice(0, 200)}`;
      problems.set(key, (problems.get(key) || 0) + 1);
    };
    const sheetFailures = { http: {}, failed: 0 };
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Performance.enable");
    if (options.cpu > 1)
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: options.cpu });
    page.on("pageerror", (error) => note("pageerror", error.message || error));
    page.on("console", (message) => {
      if (message.type() === "error") note("console.error", message.text());
    });
    page.on("requestfailed", (request) => {
      if (request.url().includes("/animate/")) sheetFailures.failed++;
      note(
        "requestfailed",
        `${request.url().split("?")[0].slice(0, 100)} ${request.failure()?.errorText}`,
      );
    });
    page.on("response", (response) => {
      if (response.status() < 400) return;
      if (response.url().includes("/animate/"))
        sheetFailures.http[response.status()] =
          (sheetFailures.http[response.status()] || 0) + 1;
      note(
        "http " + response.status(),
        response.url().split("?")[0].slice(0, 100),
      );
    });

    const metrics = async () => {
      const { metrics: list } = await cdp.send("Performance.getMetrics");
      return Object.fromEntries(list.map((m) => [m.name, m.value]));
    };
    const processCpu = async () => {
      try {
        const { processInfo } = await browserCdp.send(
          "SystemInfo.getProcessInfo",
        );
        const out = {};
        for (const info of processInfo)
          out[info.type] = (out[info.type] || 0) + info.cpuTime;
        return out;
      } catch (e) {
        return null;
      }
    };

    /** Poll the page watcher until the target scene's crowd is loaded. */
    const waitForCrowd = async (timeoutMs) => {
      const started = Date.now();
      let lastReady = -1;
      let readyStableSince = Date.now();
      for (;;) {
        await sleep(250);
        const state = await page
          .evaluate(() => ({
            marks: __worldRig.marks,
            players: __worldRig.last || null,
          }))
          .catch(() => null);
        if (!state) {
          // A closed page never recovers: fail the run so the browser still
          // closes. Other misses (mid-navigation, a crashed tab) retry until
          // the deadline.
          if (page.isClosed()) throw new Error("page closed during the join");
          // Nothing more can be measured on a page that stayed unreachable:
          // fail this run (runs already finished are written) and close.
          if (Date.now() - started > timeoutMs)
            throw new Error("page unavailable until the join deadline");
          continue;
        }
        const { marks, players } = state;
        if (marks.allSheetsMs !== undefined)
          return { ...state, complete: true };
        if (players && players.ready !== lastReady) {
          lastReady = players.ready;
          readyStableSince = Date.now();
        }
        // Some sheets never arrive (request failed): give up once nothing has
        // changed for 15 s after every player exists and the loader is idle.
        if (
          marks.loaderIdleAfterPlayersMs !== undefined &&
          Date.now() - readyStableSince > 15000
        )
          return { ...state, complete: false, reason: "sheets stalled" };
        if (Date.now() - started > timeoutMs)
          return { ...state, complete: false, reason: "timeout" };
      }
    };

    // ------------------------------------------------------------ 1. join
    log(`boot ${options.scene}, crowd ${options.crowd} (${options.layout})`);
    const navigatedAt = Date.now();
    await page.goto(target, { waitUntil: "domcontentloaded", timeout: 120000 });
    const join = await waitForCrowd(options.joinTimeout * 1000);
    await page.evaluate(() => __worldRig.stopWatch());
    log(
      `join: ${JSON.stringify(join.marks)} players ${JSON.stringify(join.players)}${join.complete ? "" : ` INCOMPLETE (${join.reason})`}`,
    );
    // The player's own zoom (BaseScene setUserZoom, clamped to the scene's
    // range): "min" zooms out as far as the scene allows. Applied after the
    // join, so the settle below also covers sheets the wider view requests.
    if (options.userZoom) {
      const applied = await page.evaluate((zoom) => {
        const scene = window.__worldScene;
        scene.setUserZoom(zoom === "min" ? 0 : Number(zoom));
        return {
          userZoom: scene.userZoom,
          cameraZoom: scene.cameras.main.zoom,
        };
      }, options.userZoom);
      result.userZoom = applied;
      log(`user zoom ${options.userZoom}: ${JSON.stringify(applied)}`);
    }
    // Settle: textures / display list / loader unchanged for 4 s (cap 30 s).
    const settleStart = Date.now();
    for (;;) {
      const last = await page.evaluate(
        () => __rig.bootSampler.lastChangeMs || 0,
      );
      const pageNow = await page.evaluate(() => performance.now());
      if (pageNow - last > 4000 || Date.now() - settleStart > 30000) break;
      await sleep(500);
    }
    const boot = await page.evaluate(() => __rig.stopBootSampler());
    await sleep(2000);

    result.join = {
      complete: join.complete,
      incompleteReason: join.reason || null,
      wallMsToComplete: Date.now() - navigatedAt,
      ...join.marks,
      players: join.players,
      bootSettledMs: boot.lastChangeMs,
      sheetCache: sheetCache ? { ...sheetCache.stats } : null,
      sheetFailures: JSON.parse(JSON.stringify(sheetFailures)),
    };

    // ----------------------------------------------------- 2. static state
    const snapshot = await page.evaluate(() => __rig.snapshot(true));
    const gameGl = (snapshot.gl || []).find((g) => g.isGameCanvas) || null;
    result.static = {
      players: await page.evaluate(() => __worldRig.players()),
      sheets: await page.evaluate(() => __worldRig.sheets()),
      canvas: snapshot.canvas,
      env: snapshot.env,
      renderer: snapshot.renderer,
      gameGl: gameGl && {
        renderer: gameGl.renderer,
        webgl2: gameGl.webgl2,
        samples: gameGl.samples,
        drawingBufferWidth: gameGl.drawingBufferWidth,
        drawingBufferHeight: gameGl.drawingBufferHeight,
        textures: gameGl.textures,
        textureMb: round(gameGl.textureBytes / 1048576, 2),
        drawingBufferMb: round(gameGl.drawingBufferBytes.total / 1048576, 2),
        estimatedGpuMb: round(
          (gameGl.textureBytes +
            gameGl.drawingBufferBytes.total +
            gameGl.renderbufferBytes +
            gameGl.bufferBytes) /
            1048576,
          2,
        ),
        largestTextures: gameGl.largestTextures,
      },
      phaserTextures: snapshot.phaserTextures && {
        keys: snapshot.phaserTextures.keys,
        uniqueSources: snapshot.phaserTextures.uniqueSources,
        mb: round(snapshot.phaserTextures.bytes / 1048576, 2),
        largest: snapshot.phaserTextures.largest,
      },
      phaser: snapshot.phaser && {
        globalAnims: snapshot.phaser.globalAnims,
        scenes: snapshot.phaser.scenes,
      },
      camera: snapshot.camera,
      displayList: snapshot.displayList,
      sceneCounts: snapshot.sceneCounts && {
        key: snapshot.sceneCounts.key,
        activeTweens: snapshot.sceneCounts.activeTweens,
        timerEvents: snapshot.sceneCounts.timerEvents,
        updateList: snapshot.sceneCounts.updateList,
        inputInteractive: snapshot.sceneCounts.inputInteractive,
      },
      jsHeapMb: snapshot.jsHeap
        ? round(snapshot.jsHeap.used / 1048576, 2)
        : null,
    };
    if (options.screenshot) {
      await page.screenshot({ path: options.screenshot });
      result.screenshot = options.screenshot;
      log(`screenshot ${options.screenshot}`);
    }

    // -------------------------------------------------- 3. timed scenarios
    const scenarios = {
      rest: async () => {
        await sleep(durationMs);
        return {};
      },
      walk: async () => {
        // Arrow keys reach Phaser's keyboard plugin on every profile.
        const legs = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
        const legMs = durationMs / legs.length;
        const start = await page.evaluate(() => __worldRig.localPlayer());
        let travel = 0;
        let previous = start;
        for (const key of legs) {
          await page.keyboard.down(key);
          await sleep(legMs);
          await page.keyboard.up(key);
          const here = await page.evaluate(() => __worldRig.localPlayer());
          if (previous && here)
            travel += Math.hypot(here.x - previous.x, here.y - previous.y);
          previous = here;
        }
        return {
          legs: legs.length,
          playerTravelWorldPx: round(travel, 1),
          start,
          end: previous,
        };
      },
      switch: async () => {
        const legs = {};
        const go = async (scene) => {
          const t0 = Date.now();
          await page.evaluate((s) => {
            __worldRig.startWatch(s);
            location.hash = `#/world/${s}`;
          }, scene);
          const expectCrowd = scene === options.crowdScene;
          const leg = expectCrowd
            ? await waitForCrowd(options.joinTimeout * 1000)
            : await (async () => {
                for (;;) {
                  await sleep(200);
                  const marks = await page.evaluate(() => __worldRig.marks);
                  const busy = await page.evaluate(
                    () => __worldRig.players().loaderBusy,
                  );
                  if (marks.sceneMs !== undefined && !busy)
                    return { marks, complete: true };
                  if (Date.now() - t0 > options.joinTimeout * 1000)
                    return { marks, complete: false, reason: "timeout" };
                }
              })();
          await page.evaluate(() => __worldRig.stopWatch());
          legs[scene === options.scene ? "back" : "out"] = {
            scene,
            complete: leg.complete,
            ...leg.marks,
            wallMs: Date.now() - t0,
          };
        };
        const started = Date.now();
        await go(options.switchTo);
        await sleep(2000);
        await go(options.scene);
        // Fill the rest of the window so frame stats cover --duration.
        const left = durationMs - (Date.now() - started);
        if (left > 0) await sleep(left);
        return { legs };
      },
    };

    const timingPass = async (name) => {
      const m0 = await metrics();
      const p0 = await processCpu();
      await page.evaluate(() => __rig.startRec(true));
      const info = await scenarios[name]();
      const rec = await page.evaluate(() => __rig.stopRec());
      const m1 = await metrics();
      const p1 = await processCpu();
      const wall = m1.Timestamp - m0.Timestamp;
      const delta = (key) => m1[key] - m0[key];
      const frames = frameStats(rec.dt);
      const heap = heapSawtooth(rec.heap, rec.wallMs);
      const light = rec.light || [];
      return {
        action: info,
        frames: {
          ...frames,
          dropped60: frames.over16_7,
        },
        mainThread: {
          wallSeconds: round(wall, 3),
          busyPct: round((delta("TaskDuration") / wall) * 100, 2),
          scriptPct: round((delta("ScriptDuration") / wall) * 100, 2),
          taskMsPerFrame: round(
            (delta("TaskDuration") * 1000) / Math.max(1, rec.dt.length),
            3,
          ),
          scriptMsPerFrame: round(
            (delta("ScriptDuration") * 1000) / Math.max(1, rec.dt.length),
            3,
          ),
          longTasks: rec.longtasks.length,
          longTaskMaxMs: rec.longtasks.length ? Math.max(...rec.longtasks) : 0,
          longTaskTotalMs: rec.longtasks.reduce((a, b) => a + b, 0),
        },
        processCpuPct:
          p0 && p1
            ? Object.fromEntries(
                Object.keys(p1).map((type) => [
                  type,
                  round((((p1[type] || 0) - (p0[type] || 0)) / wall) * 100, 2),
                ]),
              )
            : null,
        glPerFrame: {
          drawCalls: dist(rec.draws),
          vertices: dist(rec.verts),
          bindTexture: dist(rec.bindTexture),
          bufferSubData: dist(rec.bufferSubData),
          textureUploadsTotal: rec.texUploads.reduce((a, b) => a + b, 0),
          textureUploadMbTotal: round(
            rec.texUploadBytes.reduce((a, b) => a + b, 0) / 1048576,
            3,
          ),
        },
        jsHeap: heap && {
          ...heap,
          allocKbPerFrame:
            frames.fps > 0
              ? round((heap.allocMbPerSec * 1024) / frames.fps, 2)
              : null,
        },
        displayListTopLevel: light.length
          ? {
              min: Math.min(...light.map((l) => l[0])),
              max: Math.max(...light.map((l) => l[0])),
            }
          : null,
        players: await page.evaluate(() => __worldRig.players()),
        raw: { dt: rec.dt.map((x) => round(x, 1)) },
      };
    };

    result.scenarios = {};
    for (const name of options.scenarios) {
      log(`scenario ${name}`);
      result.scenarios[name] = await timingPass(name);
      const f = result.scenarios[name].frames;
      log(
        `  fps ${f.fps}, p50 ${f.p50} p95 ${f.p95} p99 ${f.p99} max ${f.max} ms, draws p50 ${result.scenarios[name].glPerFrame.drawCalls.p50}`,
      );
    }

    // ------------------------------------------- 4. attribution (optional)
    // Separate pass after the timed ones: a CPU profile and a sampling heap
    // profile over the same scenario, mapped to source functions. Frame
    // times in this pass are slowed by the profilers and are not reported.
    if (options.profileScenarios.length) {
      result.attribution = {};
      await cdp.send("Profiler.enable");
      await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
      await cdp.send("HeapProfiler.enable");
      for (const name of options.profileScenarios) {
        log(`attribution ${name}`);
        await cdp.send("HeapProfiler.startSampling", {
          samplingInterval: 8192,
          includeObjectsCollectedByMajorGC: true,
          includeObjectsCollectedByMinorGC: true,
        });
        await cdp.send("Profiler.start");
        const m0 = await metrics();
        await page.evaluate(() => __rig.startRec(true));
        const info = await scenarios[name]();
        const rec = await page.evaluate(() => __rig.stopRec());
        const m1 = await metrics();
        const { profile: cpuProfile } = await cdp.send("Profiler.stop");
        const { profile: heapProfile } = await cdp.send(
          "HeapProfiler.stopSampling",
        );
        const seconds = m1.Timestamp - m0.Timestamp;
        const fps = rec.dt.length / seconds;
        const cpu = await aggregateCpu(cpuProfile, seconds);
        result.attribution[name] = {
          action: info,
          framesPerSecond: round(fps, 2),
          cpu,
          allocation: await aggregateAllocations(heapProfile, seconds),
        };
        if (options.cpuProfileDir) {
          fs.mkdirSync(options.cpuProfileDir, { recursive: true });
          fs.writeFileSync(
            path.join(
              options.cpuProfileDir,
              `${options.profile}-${options.label}-${name}-r${runIndex + 1}.cpuprofile`,
            ),
            JSON.stringify(cpuProfile),
          );
        }
        log(
          `  js ${cpu.sampledJsMsPerSec} ms/s; top self: ${cpu.self
            .slice(0, 5)
            .map((f) => `${f.fn} ${f.msPerSec}`)
            .join(" | ")}`,
        );
      }
      await cdp.send("Profiler.disable");
    }

    result.sheetsEnd = await page.evaluate(() => __worldRig.sheets());
    result.sheetCache = sheetCache ? { ...sheetCache.stats } : null;
    result.sheetFailures = sheetFailures;
    result.problems = Object.fromEntries(
      [...problems.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40),
    );
    await context.close();
  } finally {
    await browser.close();
  }
  return result;
}

/** The numbers worth reading at a glance, printed after every run. */
function headline(run) {
  const out = {
    join: {
      complete: run.join.complete,
      sceneMs: run.join.sceneMs,
      allPlayersMs: run.join.allPlayersMs,
      sheets90pctMs: run.join.sheets90pctMs,
      allSheetsMs: run.join.allSheetsMs,
      playersReady: run.join.players && run.join.players.ready,
      playersExpected: run.join.players && run.join.players.expected,
      sheetFailures: run.join.sheetFailures,
      sheetCache: run.join.sheetCache,
    },
    static: {
      glTextures: run.static.gameGl && run.static.gameGl.textures,
      glTextureMb: run.static.gameGl && run.static.gameGl.textureMb,
      estimatedGpuMb: run.static.gameGl && run.static.gameGl.estimatedGpuMb,
      phaserTextureKeys:
        run.static.phaserTextures && run.static.phaserTextures.keys,
      phaserTextureMb:
        run.static.phaserTextures && run.static.phaserTextures.mb,
      displayListTotal: run.static.displayList && run.static.displayList.total,
      displayListTopLevel:
        run.static.displayList && run.static.displayList.topLevel,
      textObjects: run.static.displayList && run.static.displayList.textObjects,
      bumpkinSheetRequests: run.static.sheets.bumpkin.requests,
      bumpkinSheetMb: run.static.sheets.bumpkin.transferMb,
      jsHeapMb: run.static.jsHeapMb,
    },
    scenarios: {},
  };
  for (const [name, s] of Object.entries(run.scenarios || {})) {
    out.scenarios[name] = {
      fps: s.frames.fps,
      p50: s.frames.p50,
      p95: s.frames.p95,
      p99: s.frames.p99,
      max: s.frames.max,
      dropped60: s.frames.dropped60,
      over33: s.frames.over33,
      busyPct: s.mainThread.busyPct,
      scriptMsPerFrame: s.mainThread.scriptMsPerFrame,
      longTasks: s.mainThread.longTasks,
      drawCallsP50: s.glPerFrame.drawCalls.p50,
      allocMbPerSec: s.jsHeap && s.jsHeap.allocMbPerSec,
      allocKbPerFrame: s.jsHeap && s.jsHeap.allocKbPerFrame,
      action: s.action,
    };
  }
  return out;
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === "compare") {
    compare(argv[1], argv[2]);
    return;
  }
  const args = parseArgs(argv);
  const str = (name, fallback) =>
    typeof args[name] === "string" ? args[name] : fallback;
  const num = (name, fallback) =>
    args[name] !== undefined ? Number(args[name]) : fallback;
  const options = {
    profile: str("profile", "desktop"),
    crowd: num("crowd", 150),
    layout: str("layout", "spread") === "cluster" ? "cluster" : "spread",
    moving: num("moving", 0.5),
    unique: num("unique", 1),
    aura: num("aura", 0.1),
    pets: num("pets", 0.2),
    chat: num("chat", 0),
    seed: num("seed", 1),
    scene: str("scene", "plaza"),
    switchTo: str("switch-to", "beach"),
    runs: num("runs", 1),
    duration: num("duration", 20),
    joinTimeout: num("join-timeout", 120),
    url: str("url", "http://localhost:4173/"),
    out: str("out", ""),
    baseline: str("baseline", ""),
    screenshot: str("screenshot", ""),
    cpu: num("cpu", 1),
    userZoom: str("user-zoom", ""),
    sheets: str("sheets", "cache") === "network" ? "network" : "cache",
    sheetConcurrency: num("sheet-concurrency", 4),
    sheetCache: str(
      "sheet-cache",
      path.join(os.homedir(), "phaser-perf", "sheet-cache"),
    ),
    profileScenarios: str("profile-scenarios", "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    cpuProfileDir: str("cpuprofile-dir", ""),
    scenarios: str("scenarios", SCENARIOS.join(","))
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  };
  options.crowdScene = options.scene;
  options.label =
    str("label", "") ||
    `crowd${options.crowd}-${options.layout}-u${options.unique}-m${options.moving}`;
  for (const name of [...options.scenarios, ...options.profileScenarios])
    if (!SCENARIOS.includes(name))
      throw new Error(`unknown scenario "${name}" (${SCENARIOS.join(", ")})`);
  if (!PROFILES[options.profile])
    throw new Error(`unknown profile "${options.profile}"`);

  const runs = [];
  const write = () => {
    if (!options.out) return;
    fs.mkdirSync(path.dirname(path.resolve(options.out)), { recursive: true });
    fs.writeFileSync(
      options.out,
      JSON.stringify({
        meta: { ...options, runsCompleted: runs.length },
        summary: summarise(runs),
        runs,
      }),
    );
  };
  for (let i = 0; i < options.runs; i++) {
    const run = await runOnce(
      { ...options, screenshot: i === 0 ? options.screenshot : "" },
      i,
    );
    runs.push(run);
    write();
    console.log(JSON.stringify(headline(run), null, 1));
    if (i < options.runs - 1) await sleep(3000);
  }
  if (options.out) console.error(`wrote ${options.out}`);
  if (options.baseline && options.out) compare(options.baseline, options.out);
}

module.exports = { runOnce, headline };

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
