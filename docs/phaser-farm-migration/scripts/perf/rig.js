/**
 * The Phaser farm perf rig: one driver that boots the maxed fixture farm
 * (fixture.js) on a production art-mode build and records, per run, what the
 * engine holds and what it costs per frame.
 *
 *   node rig.js --profile phone|desktop [--probe <name>] [--runs N]
 *               [--out file.json] [--baseline baseline.json]
 *               [--url http://localhost:4173/] [--duration 20]
 *               [--skip-alloc] [--skip-leak] [--unmuted] [--cpu <rate>]
 *               [--screenshot file.png] [--verify]
 *               [--scenarios rest,pan,harvest,...] [--attrib] [--music-paused]
 *   node rig.js compare <baseline.json> <probe.json>
 *   node rig.js report <out.md> <run.json> [<run.json> ...]
 *
 * --probe <name> appends `&probe=<name>` to the real query string. The rig
 * only passes it through; app-side switches read it.
 * --baseline prints the diff against a baseline file after the run.
 * --verify boots the fixture, prints what rendered, takes a screenshot, stops.
 * --unmuted launches Chromium WITHOUT --mute-audio (the game itself stays
 * muted through its own setting). Only for the audio measurement.
 *
 * Rules (see RIG.md in the session notes and ARCHITECTURE.md "Measuring"):
 * production build only, served by serve.js; one headless browser at a time;
 * nothing else heavy running on the machine.
 *
 * Needs playwright-core and source-map on NODE_PATH (neither is a dependency
 * of the game; install them in a scratch directory). Chromium: CHROME_PATH,
 * else the newest Playwright Chromium in ~/Library/Caches/ms-playwright.
 * Headless, on the real GPU (ANGLE/Metal on macOS); the GL RENDERER string is
 * recorded so a software fallback is visible in the output.
 *
 * What each run does, in order:
 *   1. boot, wait for the cover to lift, wait for textures to stop arriving
 *   2. static snapshot: canvas, DPR, GL context, GPU memory, display list
 *   3. PASS A (timing), 3 scenarios of --duration seconds each:
 *        rest     no input
 *        pan      scripted drag pans (touch on phone, mouse on desktop)
 *        harvest  real taps on ready crops (through the canvas, not dispatch)
 *      frame times from rAF, GL calls per frame, JS heap per frame, CDP
 *      Performance.getMetrics deltas, per-process CPU time
 *   4. a fresh page, then PASS B (allocation): the same three scenarios under the
 *      sampling heap profiler and a v8 GC trace. Kept apart from pass A
 *      because both instruments slow the page down.
 *   5. audio: contexts, decoded bytes, state while muted and while hidden
 *   6. leak check: six farm -> interior -> farm hops, forced GC, diff
 */
const fs = require("fs");
const os = require("os");
const path = require("path");

const { execFileSync } = require("child_process");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ------------------------------------------------------------------- stats
const round = (value, places = 2) => {
  if (typeof value !== "number" || !isFinite(value)) return value;
  const f = 10 ** places;
  return Math.round(value * f) / f;
};
const quantile = (sorted, q) =>
  sorted.length
    ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]
    : null;
const mean = (values) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const median = (values) => {
  if (!values.length) return null;
  const s = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const dist = (values, places = 2) => {
  const s = values.slice().sort((a, b) => a - b);
  return {
    mean: round(mean(s), places),
    p50: round(quantile(s, 0.5), places),
    p95: round(quantile(s, 0.95), places),
    p99: round(quantile(s, 0.99), places),
    max: round(s.length ? s[s.length - 1] : null, places),
  };
};

/** Frames that missed a 60 Hz deadline. The 1 ms slack keeps on-time frames
 *  (16.67 ms +- timer noise) from being counted. */
const OVER_16_7_MS = 17.7;
const OVER_33_MS = 34.4;

const frameStats = (dt) => {
  const total = dt.reduce((a, b) => a + b, 0);
  return {
    frames: dt.length,
    fps: round(total ? (dt.length * 1000) / total : 0, 2),
    ...dist(dt, 2),
    over16_7: dt.filter((x) => x > OVER_16_7_MS).length,
    over33: dt.filter((x) => x > OVER_33_MS).length,
    over50: dt.filter((x) => x > 50).length,
  };
};

/** JS heap per frame -> allocation estimate and visible collections. */
const heapSawtooth = (heap, wallMs) => {
  if (!heap || heap.length < 2) return null;
  let grown = 0;
  let drops = 0;
  let dropped = 0;
  let bigDrops = 0;
  for (let i = 1; i < heap.length; i++) {
    const d = heap[i] - heap[i - 1];
    if (d > 0) grown += d;
    // A fall of more than 64 KB between two frames is a collection.
    if (d < -65536) {
      drops++;
      dropped += -d;
      if (d < -8 * 1048576) bigDrops++;
    }
  }
  return {
    allocMbPerSec: round(grown / 1048576 / (wallMs / 1000), 3),
    heapDrops: drops,
    heapDropsOver8Mb: bigDrops,
    droppedMb: round(dropped / 1048576, 2),
    heapMinMb: round(Math.min(...heap) / 1048576, 2),
    heapMaxMb: round(Math.max(...heap) / 1048576, 2),
    heapStartMb: round(heap[0] / 1048576, 2),
    heapEndMb: round(heap[heap.length - 1] / 1048576, 2),
  };
};

// -------------------------------------------------------------- arguments
function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      args._.push(arg);
      continue;
    }
    const name = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) args[name] = true;
    else {
      args[name] = next;
      i++;
    }
  }
  return args;
}

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = path.join(os.homedir(), "Library/Caches/ms-playwright");
  try {
    const dirs = fs
      .readdirSync(cache)
      .filter((d) => /^chromium-\d+$/.test(d))
      .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
    for (const dir of dirs) {
      for (const arch of ["chrome-mac-arm64", "chrome-mac"]) {
        const binary = path.join(
          cache,
          dir,
          arch,
          "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
        );
        if (fs.existsSync(binary)) return binary;
      }
    }
  } catch (e) {
    // fall through to Playwright's default
  }
  return undefined;
}

const PROFILES = {
  // pointer: coarse must match so the engine takes its phone branches
  // (DPR clamp, no MSAA, loader cap) - asserted in the output.
  phone: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36",
  },
  desktop: {
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  },
  // Added for the probe pass (P002 / P110 / P111): low-density desktops and a
  // coarse-pointer tablet.
  desktop1x: {
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  },
  desktop1440: {
    viewport: { width: 2560, height: 1440 },
    deviceScaleFactor: 1,
  },
  tablet: {
    viewport: { width: 820, height: 1180 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel Tablet) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
  },
};

/** Every scenario the rig knows, in the order it runs them. `landscape`
 *  leaves the page in edit mode, so the rig opens a fresh page after it. */
const ALL_SCENARIOS = [
  "rest",
  "pan",
  "harvest",
  "hover",
  "modal",
  "route",
  "home",
  "barn",
  "henhouse",
  "zoom",
  "resync",
  "resize",
  "swap",
  "landscape",
];
const DEFAULT_SCENARIOS = ["rest", "pan", "harvest"];

// ------------------------------------------------------------ source maps
const consumers = new Map();
async function consumerFor(scriptUrl) {
  if (consumers.has(scriptUrl)) return consumers.get(scriptUrl);
  let consumer = null;
  try {
    if (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(scriptUrl)) {
      const response = await fetch(scriptUrl.split("?")[0] + ".map");
      if (response.ok) {
        const { SourceMapConsumer } = require("source-map");
        consumer = await new SourceMapConsumer(await response.text());
      }
    }
  } catch (e) {
    consumer = null;
  }
  consumers.set(scriptUrl, consumer);
  return consumer;
}
/** "../../../node_modules/phaser/x.js" -> "node_modules/phaser/x.js";
 *  ".../<checkout>/src/features/x.ts" -> "src/features/x.ts". */
const cleanSource = (source) => {
  const text = (source || "").replace(/^(\.\.\/)+/, "").replace(/^\/+/, "");
  const modules = text.lastIndexOf("node_modules/");
  if (modules >= 0) return text.slice(modules);
  const src = text.indexOf("src/");
  if (src >= 0 && (src === 0 || text[src - 1] === "/")) return text.slice(src);
  return text;
};
const bucketOf = (source) => {
  if (!source) return "native/unknown";
  if (source.includes("node_modules/phaser")) return "phaser";
  if (source.startsWith("src/features/farmEngine")) return "farmEngine";
  if (/node_modules\/(react|react-dom|scheduler|react-router)/.test(source))
    return "react";
  if (source.includes("node_modules/xstate")) return "xstate";
  if (source.includes("node_modules/")) return "vendor (other)";
  if (source.startsWith("src/")) return "app (src, not engine)";
  return "other";
};

async function mapFrame(callFrame) {
  if (!callFrame.url) {
    return {
      source: "",
      label: `(${callFrame.functionName || "native"})`,
      bucket: "native/unknown",
    };
  }
  const consumer = await consumerFor(callFrame.url);
  if (consumer) {
    const pos = consumer.originalPositionFor({
      line: callFrame.lineNumber + 1,
      column: callFrame.columnNumber,
    });
    if (pos && pos.source) {
      const source = cleanSource(pos.source);
      const fn = pos.name || callFrame.functionName || "(anonymous)";
      return {
        source,
        label: `${source}:${pos.line} ${fn}`,
        bucket: bucketOf(source),
      };
    }
  }
  const file = callFrame.url.split("/").pop();
  return {
    source: file,
    label: `${file}:${callFrame.lineNumber + 1}:${callFrame.columnNumber} ${callFrame.functionName || "(anonymous)"} [unmapped]`,
    bucket: "other",
  };
}

/** Aggregate a sampling heap profile by call site. Sizes are the profiler's
 *  statistical estimate of bytes allocated over the window, collected
 *  objects included. */
async function aggregateAllocations(profile, seconds) {
  const self = new Map();
  const appCaller = new Map();
  const files = new Map();
  const buckets = {};
  let total = 0;
  const bump = (map, key, bytes) => map.set(key, (map.get(key) || 0) + bytes);

  // A builtin (Array.push, filter, ...) has no script of its own: it is
  // reported as "(push) <- the function that called it" and counted in that
  // caller's file and bucket.
  const visit = async (node, nearestApp, nearestScripted) => {
    const frame = await mapFrame(node.callFrame);
    const scripted = node.callFrame.url ? frame : nearestScripted;
    const isApp = frame.source.startsWith("src/");
    const app = isApp ? frame.label : nearestApp;
    if (node.selfSize > 0) {
      total += node.selfSize;
      const owner = scripted || frame;
      const label =
        node.callFrame.url || !scripted
          ? frame.label
          : `${frame.label} <- ${scripted.label}`;
      bump(self, label, node.selfSize);
      bump(files, owner.source || owner.label, node.selfSize);
      buckets[owner.bucket] = (buckets[owner.bucket] || 0) + node.selfSize;
      bump(appCaller, app || "(no app frame on the stack)", node.selfSize);
    }
    for (const child of node.children || []) await visit(child, app, scripted);
  };
  await visit(profile.head, null, null);

  const top = (map, n) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([site, bytes]) => ({
        site,
        kbPerSec: round(bytes / 1024 / seconds, 2),
        pct: round((bytes / Math.max(1, total)) * 100, 1),
      }));
  const bucketRates = {};
  for (const [name, bytes] of Object.entries(buckets))
    bucketRates[name] = round(bytes / 1048576 / seconds, 4);
  return {
    sampledMbPerSec: round(total / 1048576 / seconds, 3),
    sampledTotalMb: round(total / 1048576, 2),
    samples: (profile.samples || []).length,
    mbPerSecByBucket: bucketRates,
    sites: {
      self: top(self, 40),
      appCaller: top(appCaller, 40),
      file: top(files, 25),
    },
  };
}

/** GC events out of a chrome trace. */
function gcFromTrace(buffer, fromUs, toUs) {
  let events;
  try {
    const parsed = JSON.parse(buffer.toString("utf8"));
    events = parsed.traceEvents || parsed;
  } catch (e) {
    return { error: "trace parse failed: " + String(e).slice(0, 80) };
  }
  const out = {
    minorCount: 0,
    minorMs: 0,
    majorCount: 0,
    majorMs: 0,
    maxPauseMs: 0,
    otherGcEventNames: {},
  };
  const open = new Map();
  for (const event of events) {
    const name = event.name;
    // Only collections that started inside the measured window (the trace
    // itself starts a little before it and stops a little after). Trace `ts`
    // and Performance.getMetrics' Timestamp are the same monotonic clock.
    if (
      fromUs !== undefined &&
      typeof event.ts === "number" &&
      (event.ts < fromUs || event.ts > toUs)
    )
      continue;
    if (name !== "MinorGC" && name !== "MajorGC") {
      if (name && /GC/.test(name) && event.ph === "X")
        out.otherGcEventNames[name] = (out.otherGcEventNames[name] || 0) + 1;
      continue;
    }
    let durationMs = null;
    if (event.ph === "X") durationMs = (event.dur || 0) / 1000;
    else if (event.ph === "B")
      open.set(`${event.pid}:${event.tid}:${name}`, event.ts);
    else if (event.ph === "E") {
      const key = `${event.pid}:${event.tid}:${name}`;
      if (open.has(key)) {
        durationMs = (event.ts - open.get(key)) / 1000;
        open.delete(key);
      }
    }
    if (durationMs === null) continue;
    if (name === "MinorGC") {
      out.minorCount++;
      out.minorMs += durationMs;
    } else {
      out.majorCount++;
      out.majorMs += durationMs;
    }
    out.maxPauseMs = Math.max(out.maxPauseMs, durationMs);
  }
  out.minorMs = round(out.minorMs, 2);
  out.majorMs = round(out.majorMs, 2);
  out.maxPauseMs = round(out.maxPauseMs, 2);
  out.totalMs = round(out.minorMs + out.majorMs, 2);
  return out;
}

// ------------------------------------------------------------------ a run
async function runOnce(options, runIndex) {
  const { chromium } = require("playwright-core");
  const rigInit = require("./rig-page");
  const fixture = require("./fixture").build();
  const profile = PROFILES[options.profile];
  const durationMs = options.duration * 1000;
  const log = (...parts) =>
    console.error(`[run ${runIndex + 1}/${options.runs}]`, ...parts);

  const chromeArgs = [
    "--use-angle=metal",
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    // performance.memory is bucketed and stale without this.
    "--enable-precise-memory-info",
  ];
  if (!options.unmuted) chromeArgs.unshift("--mute-audio");
  const executablePath = findChrome();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: chromeArgs,
  });
  const result = {
    meta: {
      startedAt: new Date().toISOString(),
      profile: options.profile,
      probe: options.probe || null,
      durationSeconds: options.duration,
      url: options.url,
      chromeArgs,
      chrome: executablePath || "(playwright default)",
      browserVersion: browser.version(),
      cpuThrottle: options.cpu,
      contextOptions: profile,
      host: `${os.platform()} ${os.release()} ${os.arch()}, ${os.cpus()[0].model}, ${os.cpus().length} cores`,
      // 1/5/15 minute load average when the run started: was the machine quiet?
      loadAverage: os.loadavg().map((x) => round(x, 2)),
      fixture: fixture.summary,
    },
  };
  try {
    const context = await browser.newContext({
      ...profile,
      serviceWorkers: "block",
    });
    const browserCdp = await browser.newBrowserCDPSession();
    // P122: --delay-url <substring>:<ms> holds every matching request back.
    if (options["delay-url"]) {
      const at = options["delay-url"].lastIndexOf(":");
      const needle = options["delay-url"].slice(0, at);
      const ms = Number(options["delay-url"].slice(at + 1));
      await context.route(
        (url) => url.href.includes(needle),
        async (route) => {
          await sleep(ms);
          await route.continue();
        },
      );
    }
    await context.addInitScript(rigInit, {
      profile: options.profile,
      musicPaused: !!options["music-paused"],
    });
    const problems = new Map();
    const note = (kind, text) => {
      const key = `${kind}: ${String(text).slice(0, 300)}`;
      problems.set(key, (problems.get(key) || 0) + 1);
    };
    // `page` and `cdp` are replaced by openPage(): each pass gets its own
    // page, so its own renderer process and a clean V8 heap. (Reloading in
    // place left the first load's ~125 MB of dead objects in the heap, and
    // the major GCs that cleared them landed inside pass B's windows.)
    let page = null;
    let cdp = null;
    const openPage = async () => {
      if (page) await page.close();
      page = await context.newPage();
      cdp = await context.newCDPSession(page);
      await cdp.send("Performance.enable");
      await cdp.send("HeapProfiler.enable");
      if (options.cpu > 1)
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: options.cpu });
      page.on("pageerror", (error) =>
        note("pageerror", error.message || error),
      );
      page.on("console", (message) => {
        if (message.type() === "error") note("console.error", message.text());
        else if (message.type() === "warning")
          note("console.warn", message.text());
      });
      page.on("requestfailed", (request) =>
        note(
          "requestfailed",
          `${request.url().split("?")[0].slice(0, 160)} ${request.failure()?.errorText}`,
        ),
      );
      page.on("response", (response) => {
        if (response.status() >= 400)
          note(
            "http " + response.status(),
            response.url().split("?")[0].slice(0, 160),
          );
      });
    };
    await openPage();

    const query =
      fixture.query +
      (options.probe ? `&probe=${encodeURIComponent(options.probe)}` : "");
    const target = `${options.url}?${query}#/`;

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
    /**
     * Real memory of the GPU and renderer processes, from macOS `footprint`
     * (phys_footprint: what the OS charges the process, GPU allocations made
     * on its behalf included). The GL-side byte counts are what the page
     * ASKED for; this is the cross-check on what was actually committed.
     */
    const parseSize = (text) => {
      const match = /([\d.]+)\s*(B|KB|MB|GB)/.exec(text || "");
      if (!match) return null;
      const unit = { B: 1 / 1048576, KB: 1 / 1024, MB: 1, GB: 1024 }[match[2]];
      return round(Number(match[1]) * unit, 1);
    };
    const footprintOf = (pid) => {
      try {
        const text = execFileSync("/usr/bin/footprint", [String(pid)], {
          timeout: 15000,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        });
        const out = {
          footprintMb: parseSize(
            (/Footprint:\s*([^\n(]+)/.exec(text) || [])[1],
          ),
        };
        // The biggest categories, verbatim (dirty, clean, reclaimable, regions, name).
        out.raw = text
          .split("\n")
          .filter((line) => /^\s*[\d.]+ (B|KB|MB|GB)\s/.test(line))
          .slice(0, 8)
          .map((line) => line.trim().replace(/\s+/g, " "));
        for (const line of text.split("\n")) {
          const match =
            /^\s*([\d.]+ (?:B|KB|MB|GB))\s+.*?\d+\s+(IOAccelerator[^\n]*|IOSurface[^\n]*)$/.exec(
              line,
            );
          if (match) {
            const key =
              match[2]
                .trim()
                .replace(/[^A-Za-z]+/g, "_")
                .replace(/_$/, "") + "Mb";
            out[key] = round((out[key] || 0) + parseSize(match[1]), 1);
          }
        }
        return out;
      } catch (e) {
        return null;
      }
    };
    const processMemory = async () => {
      if (os.platform() !== "darwin") return null;
      try {
        const { processInfo } = await browserCdp.send(
          "SystemInfo.getProcessInfo",
        );
        const out = {};
        const gpu = processInfo.find((info) => info.type === "GPU");
        if (gpu) out.gpu = footprintOf(gpu.id);
        const renderers = processInfo
          .filter((info) => info.type === "renderer")
          .map((info) => footprintOf(info.id))
          .filter((f) => f && f.footprintMb !== null)
          .sort((a, b) => b.footprintMb - a.footprintMb);
        // The page's renderer is the big one; the others are spares.
        // The whole footprint object (raw categories included; P098). Its
        // `raw` lines are kept out of the summary by SKIP_KEYS.
        if (renderers.length) out.renderer = renderers[0];
        return out;
      } catch (e) {
        return null;
      }
    };
    const forceGc = async () => {
      await cdp.send("HeapProfiler.collectGarbage");
      await sleep(150);
      await cdp.send("HeapProfiler.collectGarbage");
      await sleep(150);
      const usage = await cdp.send("Runtime.getHeapUsage");
      return { usedBytes: usage.usedSize, totalBytes: usage.totalSize };
    };

    const boot = async () => {
      // Through about:blank first: going to the same URL again (it ends in
      // "#/") is a same-document navigation, which would NOT reload the game.
      await page.goto("about:blank");
      const started = Date.now();
      await page.goto(target, { waitUntil: "commit" });
      await page.waitForFunction(
        () =>
          performance
            .getEntriesByType("mark")
            .some((m) => m.name === "farm:cover-lift"),
        null,
        { timeout: 180000 },
      );
      const coverLiftMs = Date.now() - started;
      // Settle: wait until GL textures and the display list stop changing.
      let last = "";
      let stable = 0;
      for (let i = 0; i < 60 && stable < 4; i++) {
        await sleep(1000);
        const now = await page.evaluate(() => {
          const main = __rig.glContexts.find(
            (c) => window.__farmGame && c.canvas === window.__farmGame.canvas,
          );
          const scene = window.__farmScene;
          return [
            main ? main.textures.size : 0,
            scene && scene.children ? scene.children.list.length : 0,
            scene && scene.load ? scene.load.isLoading() : false,
          ].join("/");
        });
        stable = now === last ? stable + 1 : 0;
        last = now;
      }
      await sleep(3000);
      const marks = await page.evaluate(() =>
        performance
          .getEntriesByType("mark")
          .filter((m) => m.name.startsWith("farm:"))
          .map((m) => [m.name, Math.round(m.startTime)]),
      );
      // Added for the probe pass (P113 / P114 / P115 / P118 / P119 / P121):
      // what the boot did, from navigation to settled.
      const bootWindow = await page.evaluate(() => {
        const sampler = __rig.stopBootSampler ? __rig.stopBootSampler() : null;
        const tasks = __rig.bootLongtasks || [];
        const c = __rig.counters;
        return {
          lastChangeMs: sampler ? sampler.lastChangeMs : null,
          longTasks: tasks.length,
          longTaskMaxMs: tasks.length ? Math.max(...tasks.map((t) => t[1])) : 0,
          longTaskTotalMs: tasks.reduce((a, t) => a + t[1], 0),
          drawCalls: c.draws,
          texUploads: c.texImage2D + c.texSubImage2D,
          texUploadMb: Math.round((c.texUploadBytes / 1048576) * 100) / 100,
          createFramebuffer: c.createFramebuffer,
          renderbufferStorage: c.renderbufferStorage,
          createProgram: c.createProgram,
          liveContexts: __rig.liveContexts ? __rig.liveContexts() : null,
        };
      });
      const markMap = Object.fromEntries(marks);
      const phase = (a, b) =>
        typeof markMap[a] === "number" && typeof markMap[b] === "number"
          ? markMap[b] - markMap[a]
          : null;
      return {
        coverLiftWallMs: coverLiftMs,
        settledWallMs: Date.now() - started,
        settledState: last,
        marks: markMap,
        window: bootWindow,
        phases: {
          engineCreateMs: phase(
            "farm:engine-create:start",
            "farm:engine-create:end",
          ),
          engineToGameReadyMs: phase(
            "farm:engine-create:end",
            "farm:game-ready",
          ),
          sceneCreateToReadyMs: phase(
            "farm:scene-create:farm",
            "farm:scene-ready:farm",
          ),
          readyToCoverLiftMs: phase("farm:scene-ready:farm", "farm:cover-lift"),
        },
      };
    };

    // ----------------------------------------------------------- scenarios
    const size = profile.viewport;
    const centre = {
      x: Math.round(size.width / 2),
      y: Math.round(size.height / 2),
    };
    const touch = !!profile.hasTouch;
    const pointer = {
      down: (x, y) =>
        touch
          ? cdp.send("Input.dispatchTouchEvent", {
              type: "touchStart",
              touchPoints: [{ x, y }],
            })
          : page.mouse.move(x, y).then(() => page.mouse.down()),
      move: (x, y) =>
        touch
          ? cdp.send("Input.dispatchTouchEvent", {
              type: "touchMove",
              touchPoints: [{ x, y }],
            })
          : page.mouse.move(x, y),
      up: () =>
        touch
          ? cdp.send("Input.dispatchTouchEvent", {
              type: "touchEnd",
              touchPoints: [],
            })
          : page.mouse.up(),
      tap: (x, y) =>
        touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y),
    };
    const recentre = async () => {
      await page.evaluate(() => {
        const scene = window.__farmScene;
        if (scene && scene.cameras && scene.cameras.main)
          scene.cameras.main.centerOn(0, 0);
      });
      await sleep(600);
    };

    // Drag strokes: left, up, right, down - a closed loop, so the camera
    // ends a cycle where it started. Each stroke is `STEPS` moves ~16 ms
    // apart, then a lift and a short pause while the glide plays out.
    const STROKE = Math.round(Math.min(size.width, size.height) * 0.45);
    const STEPS = 30;
    const DIRECTIONS = [
      [-1, 0],
      [0, -1],
      [1, 0],
      [0, 1],
    ];
    const stroke = async (index) => {
      const [dx, dy] = DIRECTIONS[index % 4];
      const fromX = centre.x - (dx * STROKE) / 2;
      const fromY = centre.y - (dy * STROKE) / 2;
      await pointer.down(fromX, fromY);
      for (let step = 1; step <= STEPS; step++) {
        await pointer.move(
          Math.round(fromX + (dx * STROKE * step) / STEPS),
          Math.round(fromY + (dy * STROKE * step) / STEPS),
        );
        await sleep(16);
      }
      await pointer.up();
      await sleep(120);
    };

    const scenarios = {
      rest: async () => {
        await sleep(durationMs);
        return { input: "none" };
      },
      pan: async () => {
        const deadline = Date.now() + durationMs;
        let strokes = 0;
        const scroll = () =>
          page.evaluate(() => {
            const camera = window.__farmScene.cameras.main;
            return [camera.scrollX, camera.scrollY];
          });
        const from = await scroll();
        await stroke(strokes++);
        const to = await scroll();
        // Every stroke is checked, not only the first: a drag that stopped
        // reaching the camera (clamped at the world edge, eaten by the HUD)
        // would otherwise leave "pan" measuring a still camera.
        let last = to;
        let moved = Math.hypot(to[0] - from[0], to[1] - from[1]) > 1 ? 1 : 0;
        let travel = Math.hypot(to[0] - from[0], to[1] - from[1]);
        while (Date.now() < deadline) {
          await stroke(strokes++);
          const now = await scroll();
          const d = Math.hypot(now[0] - last[0], now[1] - last[1]);
          if (d > 1) moved++;
          travel += d;
          last = now;
        }
        return {
          input: touch ? "CDP touch events" : "mouse events",
          strokes,
          strokesThatMovedCamera: moved,
          cameraTravelWorldPx: round(travel, 1),
          // Proof the drag reached the camera: world units moved by stroke 1.
          firstStrokeCameraDx: round(to[0] - from[0], 1),
          firstStrokeCameraDy: round(to[1] - from[1], 1),
          strokeCssPx: STROKE,
          afterWindow: async () => {
            // Close the loop outside the measured window.
            while (strokes % 4 !== 0) await stroke(strokes++);
            await recentre();
          },
        };
      },
      harvest: async () => {
        await recentre();
        const started = Date.now();
        const before = await page.evaluate(() => __rig.cropCount());
        const targets = (await page.evaluate(() => __rig.readyCrops())).filter(
          (t) => t.onCanvas,
        );
        // Spread the taps over the whole window.
        const interval = Math.max(
          120,
          Math.floor((durationMs - 1500) / Math.max(1, targets.length)),
        );
        let taps = 0;
        for (const t of targets) {
          if (Date.now() - started > durationMs - 400) break;
          const next = started + 600 + taps * interval;
          const wait = next - Date.now();
          if (wait > 0) await sleep(wait);
          await pointer.tap(t.x, t.y);
          taps++;
        }
        const left = durationMs - (Date.now() - started);
        if (left > 0) await sleep(left);
        const after = await page.evaluate(() => __rig.cropCount());
        if (!targets.length)
          log("  WARNING: no ready crop on screen - nothing was harvested");
        return {
          input: touch
            ? "touchscreen taps on the canvas"
            : "mouse clicks on the canvas",
          readyOnScreen: targets.length,
          taps,
          tapIntervalMs: interval,
          harvested: before - after,
        };
      },
    };
    // ------------------------------------- scenarios added for the probes
    // Each entry in `setups` runs BEFORE the measured window (and may return
    // { skipped } to drop the scenario on this profile); the scenario itself
    // returns an `afterWindow` that undoes the setup outside the window.
    const sceneReadyCount = () =>
      page.evaluate(
        () =>
          performance
            .getEntriesByType("mark")
            .filter((m) => m.name.startsWith("farm:scene-ready")).length,
      );
    const hopTo = async (hash) => {
      const before = await sceneReadyCount();
      await page.evaluate((h) => {
        location.hash = h;
      }, hash);
      try {
        await page.waitForFunction(
          (n) =>
            performance
              .getEntriesByType("mark")
              .filter((m) => m.name.startsWith("farm:scene-ready")).length > n,
          before,
          { timeout: 15000 },
        );
        return true;
      } catch (e) {
        return false;
      }
    };
    const restFor = async (ms) => {
      await sleep(ms);
    };
    const restWindow = async (extra) => {
      await restFor(durationMs);
      return { input: "none (at rest)", ...extra };
    };
    const interiorSetup = (hash) => async () => {
      const arrived = await hopTo(hash);
      // Past the reveal, with the room's loads settled.
      await sleep(4000);
      return { arrived };
    };
    const interiorRun = (setupInfo) =>
      restWindow({
        arrived: setupInfo && setupInfo.arrived,
        afterWindow: async () => {
          await hopTo("#/");
          await sleep(3000);
          await recentre();
        },
      });
    const closeModal = async () => {
      for (let i = 0; i < 3; i++) {
        const open = await page.evaluate(
          () => !!document.querySelector('[role="dialog"]'),
        );
        if (!open) return true;
        await page.keyboard.press("Escape");
        await sleep(400);
        const still = await page.evaluate(
          () => !!document.querySelector('[role="dialog"]'),
        );
        if (!still) return true;
        // Fall back to the panel's close button.
        await page.evaluate(() => {
          const close = document.querySelector(
            '[role="dialog"] img[src*="close"], [role="dialog"] [aria-label*="lose"]',
          );
          if (close) close.click();
        });
        await sleep(400);
      }
      return false;
    };
    const setups = {
      hover: async () =>
        touch ? { skipped: "touch profile: no hover" } : { ok: true },
      modal: async () => {
        await recentre();
        await page.evaluate(() => window.__farmBridge.farmModal.open("market"));
        await sleep(1500);
        const open = await page.evaluate(
          () => !!document.querySelector('[role="dialog"]'),
        );
        return { modalOpen: open };
      },
      route: async () => {
        await page.evaluate(() => {
          location.hash = "#/marketplace";
        });
        await sleep(3000);
        return { hash: await page.evaluate(() => location.hash) };
      },
      home: interiorSetup("#/home"),
      barn: interiorSetup("#/barn"),
      henhouse: interiorSetup("#/hen-house"),
      landscape: async () => {
        await recentre();
        await page.evaluate(() =>
          window.__farmBridge.dispatch({ type: "LANDSCAPE", location: "farm" }),
        );
        await sleep(2500);
        const target = await page.evaluate(() => __rig.dragTarget());
        if (!target) return { skipped: "no collectible on screen to drag" };
        await pointer.tap(target.x, target.y);
        await sleep(800);
        return { target };
      },
    };
    let setupInfo = null;

    scenarios.hover = async () => {
      const targets = await page.evaluate(() => __rig.hoverTargets(60));
      const deadline = Date.now() + durationMs;
      let moves = 0;
      while (Date.now() < deadline && targets.length) {
        const t = targets[moves % targets.length];
        await page.mouse.move(t.x, t.y);
        moves++;
        await sleep(100);
      }
      const left = deadline - Date.now();
      if (left > 0) await sleep(left);
      return {
        input: "mouse moves over interactive objects, one per 100 ms",
        targets: targets.length,
        moves,
        afterWindow: async () => {
          await page.mouse.move(2, 2);
          await sleep(300);
        },
      };
    };
    scenarios.modal = () =>
      restWindow({
        modalOpen: setupInfo && setupInfo.modalOpen,
        afterWindow: async () => {
          await closeModal();
          await sleep(500);
        },
      });
    scenarios.route = () =>
      restWindow({
        hash: setupInfo && setupInfo.hash,
        afterWindow: async () => {
          await page.evaluate(() => {
            location.hash = "#/";
          });
          await sleep(2000);
          await recentre();
        },
      });
    scenarios.home = () => interiorRun(setupInfo);
    scenarios.barn = () => interiorRun(setupInfo);
    scenarios.henhouse = () => interiorRun(setupInfo);
    scenarios.zoom = async () => {
      await recentre();
      const deadline = Date.now() + durationMs;
      let events = 0;
      if (!touch) {
        await page.mouse.move(centre.x, centre.y);
        await page.keyboard.down("Control");
        while (Date.now() < deadline) {
          await page.mouse.wheel(0, events % 20 < 10 ? -60 : 60);
          events++;
          await sleep(50);
        }
        await page.keyboard.up("Control");
      } else {
        // Two-finger pinch strokes, out then in.
        while (Date.now() < deadline) {
          const outward = events % 2 === 0;
          for (let step = 0; step <= 20; step++) {
            const f = outward ? step / 20 : 1 - step / 20;
            const spread = 40 + f * 80;
            await cdp.send("Input.dispatchTouchEvent", {
              type: step === 0 ? "touchStart" : "touchMove",
              touchPoints: [
                { x: centre.x - spread, y: centre.y, id: 1 },
                { x: centre.x + spread, y: centre.y, id: 2 },
              ],
            });
            await sleep(16);
          }
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
          events++;
          await sleep(150);
        }
      }
      return {
        input: touch ? "CDP two-finger pinches" : "ctrl + mouse wheel",
        events,
        cameraZoomEnd: await page.evaluate(() =>
          window.__farmScene ? window.__farmScene.cameras.main.zoom : null,
        ),
        afterWindow: async () => {
          await page.evaluate(() => {
            const scene = window.__farmScene;
            if (scene && scene.farmCamera) scene.farmCamera.setUserZoom(1);
          });
          await recentre();
        },
      };
    };
    scenarios.resync = async () => {
      const deadline = Date.now() + durationMs;
      let swaps = 0;
      await sleep(1000);
      while (Date.now() < deadline - 1500) {
        const ok = await page.evaluate(() => __rig.resyncState());
        if (ok) swaps++;
        await sleep(2000);
      }
      const left = deadline - Date.now();
      if (left > 0) await sleep(left);
      return { input: "LAYOUT_APPLIED with a deep clone, every 2 s", swaps };
    };
    scenarios.resize = async () => {
      const started = Date.now();
      const base = { ...size };
      const before = await page.evaluate(() => ({ ...__rig.counters }));
      let resizes = 0;
      for (let i = 0; i < 40; i++) {
        await page.setViewportSize({
          width: base.width,
          height: base.height - (i % 2 ? 0 : 24 + (i % 5) * 4),
        });
        resizes++;
        await sleep(50);
      }
      await page.setViewportSize(base);
      await sleep(400);
      const after = await page.evaluate(() => ({ ...__rig.counters }));
      const burst = {
        createFramebuffer: after.createFramebuffer - before.createFramebuffer,
        deleteFramebuffer: after.deleteFramebuffer - before.deleteFramebuffer,
        renderbufferStorage:
          after.renderbufferStorage - before.renderbufferStorage,
        texImage2D: after.texImage2D - before.texImage2D,
      };
      const memory = await processMemory();
      const left = durationMs - (Date.now() - started);
      if (left > 0) await sleep(left);
      return {
        input: "40 viewport changes over ~2 s, then rest",
        resizes,
        burst,
        gpuFootprintAfterBurstMb: memory?.gpu?.footprintMb ?? null,
      };
    };
    scenarios.swap = async () => {
      const started = Date.now();
      const out = { input: "farm -> #/world/plaza -> farm" };
      const engineCreatesBefore = await page.evaluate(
        () =>
          performance
            .getEntriesByType("mark")
            .filter((m) => m.name === "farm:engine-create:start").length,
      );
      const liftsBefore = await page.evaluate(
        () =>
          performance
            .getEntriesByType("mark")
            .filter((m) => m.name === "farm:cover-lift").length,
      );
      await page.evaluate(() => {
        location.hash = "#/world/plaza";
      });
      await sleep(500);
      out.liveContextsAt500ms = await page.evaluate(() => __rig.liveContexts());
      const m500 = await processMemory();
      out.gpuFootprintAt500msMb = m500?.gpu?.footprintMb ?? null;
      await sleep(Math.max(0, 6000 - (Date.now() - started)));
      out.liveContextsAt6s = await page.evaluate(() => __rig.liveContexts());
      const m6 = await processMemory();
      out.gpuFootprintAt6sMb = m6?.gpu?.footprintMb ?? null;
      const readyBefore = await sceneReadyCount();
      const backAt = Date.now();
      await page.evaluate(() => {
        location.hash = "#/";
      });
      try {
        await page.waitForFunction(
          (n) =>
            performance
              .getEntriesByType("mark")
              .filter((m) => m.name.startsWith("farm:scene-ready")).length > n,
          readyBefore,
          { timeout: 20000 },
        );
        out.backToFarmMs = Date.now() - backAt;
      } catch (e) {
        out.backToFarmMs = null;
      }
      // A cold boot on the return re-creates the FX pool: count it.
      out.coldBootOnReturn = await page.evaluate(
        (n) =>
          performance
            .getEntriesByType("mark")
            .filter((m) => m.name === "farm:engine-create:start").length > n,
        engineCreatesBefore,
      );
      const left = durationMs - (Date.now() - started);
      if (left > 0) await sleep(left);
      out.liveContextsEnd = await page.evaluate(() => __rig.liveContexts());
      out.afterWindow = async () => {
        await sleep(3000);
        await recentre();
      };
      return out;
    };
    scenarios.landscape = async () => {
      const target = setupInfo && setupInfo.target;
      const deadline = Date.now() + durationMs;
      let strokes = 0;
      let moves = 0;
      const tile = target.tilePx;
      while (Date.now() < deadline) {
        await pointer.down(target.x, target.y);
        // Out three tiles in 15 moves and back in 15: about five pointer
        // events per tile, as a finger drag delivers.
        for (let step = 1; step <= 30; step++) {
          const f = step <= 15 ? step / 15 : (30 - step) / 15;
          const dx = (strokes % 2 ? -1 : 1) * f * 3 * tile;
          await pointer.move(Math.round(target.x + dx), target.y);
          moves++;
          await sleep(16);
        }
        await pointer.up();
        strokes++;
        await sleep(150);
      }
      return {
        input: "drag a selected collectible 3 tiles out and back",
        target: target.name,
        strokes,
        moves,
        afterWindow: async () => {
          // Edit mode cannot be left without a SAVE (an API call in art
          // mode): start from a fresh page instead.
          freshPageNeeded = true;
        },
      };
    };
    let freshPageNeeded = false;

    const SCENARIOS = (options.scenarios || DEFAULT_SCENARIOS).filter(
      (name) => name !== "boot",
    );

    const perFrame = (values) => ({
      mean: round(mean(values), 2),
      p50: quantile(
        values.slice().sort((a, b) => a - b),
        0.5,
      ),
      max: values.length ? Math.max(...values) : null,
    });

    const counterKeys = [
      "createFramebuffer",
      "deleteFramebuffer",
      "renderbufferStorage",
      "createProgram",
      "createTexture",
      "deleteTexture",
      "texUploadsCanvas",
      "texUploadsImage",
      "texUploadsOther",
      "texUploadBytesCanvas",
      "clear",
    ];
    const readCounters = () =>
      page.evaluate(() => ({
        c: { ...__rig.counters },
        probe: window.__probeStats ? { ...window.__probeStats } : null,
      }));
    const counterDiff = (a, b) => {
      const out = {};
      for (const key of counterKeys)
        out[key] = (b.c[key] || 0) - (a.c[key] || 0);
      out.texUploadMbCanvas = round(out.texUploadBytesCanvas / 1048576, 3);
      delete out.texUploadBytesCanvas;
      if (b.probe) {
        out.probeStats = {};
        for (const key of Object.keys(b.probe))
          out.probeStats[key] =
            (b.probe[key] || 0) - ((a.probe || {})[key] || 0);
      }
      return out;
    };
    const uploadSites = async () => {
      const stacks = await page.evaluate(() => {
        const out = [...__rig.uploadStacks.entries()];
        __rig.uploadStacks.clear();
        __rig.attribOn = false;
        return out;
      });
      const bySite = new Map();
      for (const [stack, [count, bytes]] of stacks) {
        let label = "(no app frame)";
        for (const line of stack.split("\n")) {
          const match = line.match(/(https?:\/\/[^\s)]+):(\d+):(\d+)/);
          if (!match) continue;
          const mapped = await mapFrame({
            url: match[1],
            lineNumber: Number(match[2]) - 1,
            columnNumber: Number(match[3]) - 1,
            functionName: (line.match(/at (\S+) \(/) || [])[1] || "",
          });
          if (mapped.source.startsWith("src/")) {
            label = mapped.label;
            break;
          }
          if (label === "(no app frame)") label = mapped.label;
        }
        const entry = bySite.get(label) || { uploads: 0, mb: 0 };
        entry.uploads += count;
        entry.mb += bytes / 1048576;
        bySite.set(label, entry);
      }
      return [...bySite.entries()]
        .map(([site, v]) => ({ site, uploads: v.uploads, mb: round(v.mb, 3) }))
        .sort((a, b) => b.uploads - a.uploads)
        .slice(0, 25);
    };

    const timingPass = async (name) => {
      setupInfo = setups[name] ? await setups[name]() : null;
      if (setupInfo && setupInfo.skipped) return { skipped: setupInfo.skipped };
      if (options.attrib)
        await page.evaluate(() => {
          __rig.uploadStacks.clear();
          __rig.attribOn = true;
        });
      const k0 = await readCounters();
      const m0 = await metrics();
      const p0 = await processCpu();
      await page.evaluate(() => __rig.startRec(true));
      const info = await scenarios[name]();
      const rec = await page.evaluate(() => __rig.stopRec());
      const m1 = await metrics();
      const p1 = await processCpu();
      const k1 = await readCounters();
      const sites = options.attrib ? await uploadSites() : undefined;
      if (info.afterWindow) {
        await info.afterWindow();
        delete info.afterWindow;
      }
      const wall = m1.Timestamp - m0.Timestamp;
      const delta = (key) => m1[key] - m0[key];
      const light = rec.light || [];
      return {
        action: info,
        counters: counterDiff(k0, k1),
        uploadSites: sites,
        frames: frameStats(rec.dt),
        mainThread: {
          wallSeconds: round(wall, 3),
          busyPct: round((delta("TaskDuration") / wall) * 100, 2),
          scriptPct: round((delta("ScriptDuration") / wall) * 100, 2),
          layoutPct: round((delta("LayoutDuration") / wall) * 100, 3),
          recalcStylePct: round((delta("RecalcStyleDuration") / wall) * 100, 3),
          v8CompilePct: round((delta("V8CompileDuration") / wall) * 100, 3),
          taskMsPerFrame: round(
            (delta("TaskDuration") * 1000) / Math.max(1, rec.dt.length),
            3,
          ),
          scriptMsPerFrame: round(
            (delta("ScriptDuration") * 1000) / Math.max(1, rec.dt.length),
            3,
          ),
          layoutCount: delta("LayoutCount"),
          recalcStyleCount: delta("RecalcStyleCount"),
          longTasks: rec.longtasks.length,
          longTaskMaxMs: rec.longtasks.length ? Math.max(...rec.longtasks) : 0,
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
          drawCalls: perFrame(rec.draws),
          vertices: perFrame(rec.verts),
          bindTexture: perFrame(rec.bindTexture),
          bindFramebuffer: perFrame(rec.bindFramebuffer),
          useProgram: perFrame(rec.useProgram),
          bufferSubData: perFrame(rec.bufferSubData),
          textureUploadsTotal: rec.texUploads.reduce((a, b) => a + b, 0),
          textureUploadMbTotal: round(
            rec.texUploadBytes.reduce((a, b) => a + b, 0) / 1048576,
            3,
          ),
        },
        jsHeap: heapSawtooth(rec.heap, rec.wallMs),
        jsHeapCdp: {
          usedStartMb: round(m0.JSHeapUsedSize / 1048576, 2),
          usedEndMb: round(m1.JSHeapUsedSize / 1048576, 2),
          totalEndMb: round(m1.JSHeapTotalSize / 1048576, 2),
        },
        scene: {
          topLevelObjectsMax: light.length
            ? Math.max(...light.map((l) => l[0]))
            : null,
          topLevelObjectsMin: light.length
            ? Math.min(...light.map((l) => l[0]))
            : null,
          tweensMax: light.length ? Math.max(...light.map((l) => l[1])) : null,
          tweensMean: light.length
            ? round(mean(light.map((l) => l[1])), 1)
            : null,
        },
        raw: { dt: rec.dt.map((x) => round(x, 1)) },
      };
    };

    const allocPass = async (name) => {
      setupInfo = setups[name] ? await setups[name]() : null;
      if (setupInfo && setupInfo.skipped) return { skipped: setupInfo.skipped };
      await cdp.send("HeapProfiler.startSampling", {
        samplingInterval: 8192,
        includeObjectsCollectedByMajorGC: true,
        includeObjectsCollectedByMinorGC: true,
      });
      await browser.startTracing(page, {
        // MinorGC / MajorGC are emitted under "devtools.timeline,v8"; asking
        // for "v8" alone gets them without the rest of the timeline.
        categories: ["v8"],
      });
      const m0 = await metrics();
      await page.evaluate(() => __rig.startRec(true));
      const info = await scenarios[name]();
      const rec = await page.evaluate(() => __rig.stopRec());
      const m1 = await metrics();
      const trace = await browser.stopTracing();
      const { profile: heapProfile } = await cdp.send(
        "HeapProfiler.stopSampling",
      );
      if (info.afterWindow) {
        await info.afterWindow();
        delete info.afterWindow;
      }
      const seconds = m1.Timestamp - m0.Timestamp;
      const allocation = await aggregateAllocations(heapProfile, seconds);
      return {
        action: info,
        windowSeconds: round(seconds, 3),
        ...allocation,
        gc: gcFromTrace(trace, m0.Timestamp * 1e6, m1.Timestamp * 1e6),
        // Same window as the GC trace, to calibrate pass A's heap sawtooth.
        jsHeapWhileProfiling: heapSawtooth(rec.heap, rec.wallMs),
        // For reference only: frame times here are slowed by the profilers.
        framesWhileProfiling: frameStats(rec.dt),
        busyPctWhileProfiling: round(
          ((m1.TaskDuration - m0.TaskDuration) / seconds) * 100,
          2,
        ),
      };
    };

    // -------------------------------------------------------------- 1 boot
    // The GPU process before the game exists, for scale.
    await page.goto("about:blank");
    await sleep(1500);
    result.blankPage = { processMemory: await processMemory() };
    log(
      "booting",
      options.profile,
      options.probe ? `probe=${options.probe}` : "",
    );
    result.boot = await boot();
    const staticSnapshot = await page.evaluate(() => __rig.snapshot(true));
    // No forced GC here. HeapProfiler.collectGarbage shrinks V8's young
    // generation and it stays shrunk: the page then scavenges ~10 times a
    // second instead of ~0.8 (203 vs 16 in 20 s at rest, measured), which
    // put pass A in a state no player is in. heapAfterGc is taken after the
    // timing pass instead.
    result.static = {
      ...staticSnapshot,
      processMemory: await processMemory(),
    };
    const mainGl = (staticSnapshot.gl || []).find((c) => c.isGameCanvas);
    result.static.gameGl = mainGl || null;
    result.static.otherGlContexts = (staticSnapshot.gl || []).filter(
      (c) => !c.isGameCanvas,
    ).length;
    delete result.static.gl;
    result.checks = {
      pointerCoarse: staticSnapshot.env
        ? staticSnapshot.env.pointerCoarse
        : null,
      pointerCoarseExpected: !!profile.hasTouch,
      glRenderer: mainGl ? mainGl.renderer : null,
      softwareGl: mainGl
        ? /swiftshader|llvmpipe|software/i.test(mainGl.renderer || "")
        : null,
      engineDpr: staticSnapshot.env ? staticSnapshot.env.engineDpr : null,
    };
    log(
      "booted:",
      `canvas ${staticSnapshot.canvas?.width}x${staticSnapshot.canvas?.height}`,
      `dpr ${result.checks.engineDpr}`,
      `coarse ${result.checks.pointerCoarse}`,
      `GL "${result.checks.glRenderer}"`,
      `objects ${staticSnapshot.displayList?.total}`,
      `textures ${mainGl?.textures}`,
    );

    if (options.screenshot || options.verify) {
      const file =
        options.screenshot ||
        path.join(os.tmpdir(), `rig-${options.profile}.png`);
      await page.screenshot({ path: file });
      result.screenshot = file;
    }

    if (options.verify || (options.scenarios && !SCENARIOS.length)) {
      // --verify, or --scenarios boot: the boot and static snapshot only.
      result.problems = Object.fromEntries(problems);
      return result;
    }

    // ------------------------------------------------------ 3 timing pass
    result.timing = {};
    for (const name of SCENARIOS) {
      log("timing:", name);
      await sleep(1000);
      result.timing[name] = await timingPass(name);
      const t = result.timing[name];
      if (t.skipped) {
        log("  skipped:", t.skipped);
        continue;
      }
      if (freshPageNeeded) {
        freshPageNeeded = false;
        log("  fresh page after", name);
        await openPage();
        await boot();
      }
      log(
        `  fps ${t.frames.fps} mean ${t.frames.mean}ms p95 ${t.frames.p95} p99 ${t.frames.p99} worst ${t.frames.max}`,
        `busy ${t.mainThread.busyPct}% draws ${t.glPerFrame.drawCalls.mean}`,
        `heap ${t.jsHeap ? t.jsHeap.allocMbPerSec : "?"}MB/s`,
        name === "harvest"
          ? `harvested ${t.action.harvested}/${t.action.taps}`
          : "",
      );
    }
    result.afterTiming = await page.evaluate(() => {
      const s = __rig.snapshot(false);
      return { displayList: s.displayList, sceneCounts: s.sceneCounts };
    });
    // Live JS heap after a forced GC, at the end of pass A (so after the
    // harvest scenario), not straight after boot - see the note at the
    // static snapshot.
    result.static.heapAfterGc = await forceGc();
    // P097: the same footprint reading, after the forced GC.
    result.static.processMemoryAfterGc = await processMemory();

    // -------------------------------------------------- 4 allocation pass
    if (!options["skip-alloc"]) {
      log("fresh page for the allocation pass");
      await openPage();
      result.bootSecond = await boot();
      result.alloc = {};
      for (const name of SCENARIOS) {
        log("alloc:", name);
        await sleep(1000);
        result.alloc[name] = await allocPass(name);
        const a = result.alloc[name];
        if (a.skipped) {
          log("  skipped:", a.skipped);
          continue;
        }
        if (freshPageNeeded) {
          freshPageNeeded = false;
          log("  fresh page after", name);
          await openPage();
          await boot();
        }
        log(
          `  sampled ${a.sampledMbPerSec}MB/s`,
          `GC minor ${a.gc.minorCount} (${a.gc.minorMs}ms) major ${a.gc.majorCount} (${a.gc.majorMs}ms)`,
          name === "harvest"
            ? `harvested ${a.action.harvested}/${a.action.taps}`
            : "",
        );
      }
    }

    if (!options["skip-audio"]) {
      // ------------------------------------------------------------ 5 audio
      log("audio + hidden tab");
      const audio = { chromeMuteAudioFlag: !options.unmuted };
      audio.whileVisible = await page.evaluate(() => __rig.audioSummary());
      const framesBefore = await page.evaluate(() => __rig.frames);
      const other = await context.newPage();
      await other.goto("about:blank");
      await other.bringToFront();
      await sleep(1500);
      let visibility = await page.evaluate(() => document.visibilityState);
      audio.hideMethod = "real: another tab brought to the front";
      if (visibility !== "hidden") {
        // Headless did not hide the tab: fake it the way a browser would report
        // it (document.hidden + visibilitychange + blur). rAF keeps running.
        audio.hideMethod =
          "synthetic: document.visibilityState overridden + visibilitychange/blur dispatched";
        await page.evaluate(() => {
          Object.defineProperty(document, "visibilityState", {
            get: () => "hidden",
            configurable: true,
          });
          Object.defineProperty(document, "hidden", {
            get: () => true,
            configurable: true,
          });
          document.dispatchEvent(new Event("visibilitychange"));
          window.dispatchEvent(new Event("blur"));
        });
      }
      const hiddenStart = await page.evaluate(() => __rig.frames);
      const hiddenDraws = await page.evaluate(() => __rig.counters.draws);
      await sleep(3000);
      audio.whileHidden = await page.evaluate(() => {
        const game = window.__farmGame;
        return {
          visibilityState: document.visibilityState,
          frames: __rig.frames,
          phaserLoopRunning: game ? game.loop.running : null,
          summary: __rig.audioSummary(),
        };
      });
      audio.rafFramesWhileHidden3s = audio.whileHidden.frames - hiddenStart;
      audio.drawCallsWhileHidden3s =
        (await page.evaluate(() => __rig.counters.draws)) - hiddenDraws;
      audio.rafFramesBeforeHide = framesBefore;
      delete audio.whileHidden.frames;
      if (audio.hideMethod.startsWith("synthetic")) {
        await page.evaluate(() => {
          delete document.visibilityState;
          delete document.hidden;
          document.dispatchEvent(new Event("visibilitychange"));
          window.dispatchEvent(new Event("focus"));
        });
      }
      await other.close();
      await page.bringToFront();
      await sleep(1500);
      audio.afterShownAgain = await page.evaluate(() => {
        const game = window.__farmGame;
        const s = __rig.audioSummary();
        return {
          visibilityState: document.visibilityState,
          phaserLoopRunning: game ? game.loop.running : null,
          audioContextStates: s.audioContexts.map((c) => c.state),
        };
      });
      // Map the construction stacks back to source.
      for (const entry of audio.whileVisible.audioContexts) {
        const frames = [];
        for (const line of entry.stack.split("\n").slice(1, 9)) {
          const match = line.match(/(https?:\/\/[^\s)]+):(\d+):(\d+)/);
          if (!match) continue;
          const mapped = await mapFrame({
            url: match[1],
            lineNumber: Number(match[2]) - 1,
            columnNumber: Number(match[3]) - 1,
            functionName: (line.match(/at (\S+) \(/) || [])[1] || "",
          });
          frames.push(mapped.label);
        }
        entry.stackMapped = frames;
        delete entry.stack;
      }
      for (const entry of audio.whileHidden.summary.audioContexts)
        delete entry.stack;
      audio.statesMuted = audio.whileVisible.audioContexts.map((c) => c.state);
      audio.statesHidden = audio.whileHidden.summary.audioContexts.map(
        (c) => c.state,
      );
      result.audio = audio;
    }
    // ------------------------------------------------------- 6 leak check
    if (!options["skip-leak"]) {
      log("leak check: six farm -> interior -> farm hops");
      const leakSnapshot = async () => {
        const heap = await forceGc();
        const m = await metrics();
        const s = await page.evaluate(() => __rig.snapshot(false));
        const gl = (s.gl || []).find((c) => c.isGameCanvas) || {};
        const emitters = {};
        for (const [name, value] of Object.entries(s.phaser?.emitters || {}))
          emitters[name] = value ? value.total : null;
        return {
          glTextures: gl.textures,
          glTextureMb: round((gl.textureBytes || 0) / 1048576, 3),
          glFramebuffers: gl.framebuffers,
          glRenderbuffers: gl.renderbuffers,
          glRenderbufferMb: round((gl.renderbufferBytes || 0) / 1048576, 3),
          glBuffers: gl.buffers,
          glPrograms: gl.programs,
          phaserTextureKeys: s.phaserTextures?.keys,
          phaserTextureMb: round((s.phaserTextures?.bytes || 0) / 1048576, 3),
          phaserScenes: s.phaser?.scenes,
          phaserGlobalAnims: s.phaser?.globalAnims,
          displayListTotal: s.displayList?.total,
          displayListTopLevel: s.displayList?.topLevel,
          tweens: s.sceneCounts?.tweensTotal,
          timerEvents: s.sceneCounts?.timerEvents,
          updateList: s.sceneCounts?.updateList,
          interactiveObjects: s.sceneCounts?.inputInteractive,
          sceneEmitterListeners: s.sceneCounts?.sceneEmitter?.total,
          gameEmitterListeners: emitters,
          domListenersTracked: s.domListeners?.live,
          domListenersByKey: s.domListeners?.byKey,
          cdpJsEventListeners: m.JSEventListeners,
          domNodes: m.Nodes,
          documents: m.Documents,
          jsHeapUsedMb: round(heap.usedBytes / 1048576, 3),
          canvases: s.canvases,
          processMemory: await processMemory(),
        };
      };
      const sceneReadyCount = () =>
        page.evaluate(
          () =>
            performance
              .getEntriesByType("mark")
              .filter((m) => m.name.startsWith("farm:scene-ready")).length,
        );
      const hop = async (hash) => {
        const before = await sceneReadyCount();
        await page.evaluate((h) => {
          location.hash = h;
        }, hash);
        let arrived = true;
        try {
          await page.waitForFunction(
            (n) =>
              performance
                .getEntriesByType("mark")
                .filter((m) => m.name.startsWith("farm:scene-ready")).length >
              n,
            before,
            { timeout: 10000 },
          );
        } catch (e) {
          arrived = false;
        }
        // Past the engine's release grace and the reveal, with loads settled.
        await sleep(2500);
        return arrived;
      };
      const interiors = [
        "#/home",
        "#/barn",
        "#/hen-house",
        "#/home",
        "#/barn",
        "#/hen-house",
      ];
      const leak = { hops: [], snapshots: {} };
      await recentre();
      leak.snapshots.before = await leakSnapshot();
      for (let i = 0; i < interiors.length; i++) {
        const there = await hop(interiors[i]);
        const sceneKey = await page.evaluate(
          () => window.__farmScene && window.__farmScene.sys.settings.key,
        );
        const back = await hop("#/");
        leak.hops.push({
          to: interiors[i],
          sceneReady: there,
          sceneKey,
          backReady: back,
        });
        // After the first lap every surface's art is cached by design; laps
        // 4-6 revisit the same three surfaces, so growth there is a leak.
        if (i === 2) leak.snapshots.afterLap3 = await leakSnapshot();
      }
      leak.snapshots.afterLap6 = await leakSnapshot();
      const numericDiff = (a, b) => {
        const out = {};
        for (const key of Object.keys(b)) {
          if (typeof b[key] === "number" && typeof a[key] === "number")
            out[key] = round(b[key] - a[key], 3);
        }
        for (const proc of ["gpu", "renderer"]) {
          const x = a.processMemory?.[proc]?.footprintMb;
          const y = b.processMemory?.[proc]?.footprintMb;
          if (typeof x === "number" && typeof y === "number")
            out[`${proc}FootprintMb`] = round(y - x, 1);
        }
        return out;
      };
      leak.diffBeforeToLap6 = numericDiff(
        leak.snapshots.before,
        leak.snapshots.afterLap6,
      );
      // The honest leak number: the second three laps repeat the first three.
      leak.diffLap3ToLap6 = numericDiff(
        leak.snapshots.afterLap3,
        leak.snapshots.afterLap6,
      );
      const keyDiff = (a, b) => {
        const out = {};
        for (const key of new Set([
          ...Object.keys(a || {}),
          ...Object.keys(b || {}),
        ])) {
          const d = ((b || {})[key] || 0) - ((a || {})[key] || 0);
          if (d) out[key] = d;
        }
        return out;
      };
      leak.domListenerDiffLap3ToLap6 = keyDiff(
        leak.snapshots.afterLap3.domListenersByKey,
        leak.snapshots.afterLap6.domListenersByKey,
      );
      leak.gameEmitterDiffLap3ToLap6 = keyDiff(
        leak.snapshots.afterLap3.gameEmitterListeners,
        leak.snapshots.afterLap6.gameEmitterListeners,
      );
      result.leak = leak;
      log(
        "  laps 4-6 diff:",
        JSON.stringify({
          glTextures: leak.diffLap3ToLap6.glTextures,
          glTextureMb: leak.diffLap3ToLap6.glTextureMb,
          fbo: leak.diffLap3ToLap6.glFramebuffers,
          objects: leak.diffLap3ToLap6.displayListTotal,
          heapMb: leak.diffLap3ToLap6.jsHeapUsedMb,
          listeners: leak.diffLap3ToLap6.cdpJsEventListeners,
        }),
      );
    }

    result.problems = Object.fromEntries(problems);
    result.meta.finishedAt = new Date().toISOString();
    return result;
  } finally {
    await browser.close();
  }
}

// ---------------------------------------------------------------- summary
const SKIP_KEYS =
  /^(raw|loadAverage|sites|problems|marks|meta|largest|largestTextures|fxRenderTargetSizes|decodedList|audioContexts|stack|stackMapped|hops|screenshot|otherGcEventNames|requestedAttributes|actualAttributes|contextOptions|domListenersByKey|byEvent|view|settledState)$/;

function flatten(value, prefix, out) {
  if (typeof value === "number") {
    if (isFinite(value)) out[prefix] = value;
    return;
  }
  if (typeof value === "boolean") {
    out[prefix] = value ? 1 : 0;
    return;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if (SKIP_KEYS.test(key)) continue;
    flatten(child, prefix ? `${prefix}.${key}` : key, out);
  }
}

function summarise(runs) {
  const flat = runs.map((run) => {
    const out = {};
    flatten(run, "", out);
    return out;
  });
  const keys = [...new Set(flat.flatMap((f) => Object.keys(f)))];
  const summary = {};
  for (const key of keys) {
    const values = flat.map((f) => f[key]).filter((v) => typeof v === "number");
    if (!values.length) continue;
    const med = median(values);
    const min = Math.min(...values);
    const max = Math.max(...values);
    summary[key] = {
      values,
      median: round(med, 4),
      min,
      max,
      spreadPct: med
        ? round(((max - min) / Math.abs(med)) * 100, 1)
        : max === min
          ? 0
          : null,
    };
  }
  return summary;
}

/** Allocation call sites across runs: median kB/s per site. */
function summariseSites(runs, scenario, kind) {
  const bySite = new Map();
  runs.forEach((run, index) => {
    const sites = run.alloc?.[scenario]?.sites?.[kind] || [];
    for (const { site, kbPerSec } of sites) {
      if (!bySite.has(site)) bySite.set(site, new Array(runs.length).fill(0));
      bySite.get(site)[index] = kbPerSec;
    }
  });
  return [...bySite.entries()]
    .map(([site, values]) => ({ site, values, median: median(values) }))
    .sort((a, b) => b.median - a.median);
}

const fmt = (value) => {
  if (value === null || value === undefined) return "-";
  if (typeof value !== "number") return String(value);
  if (Number.isInteger(value)) return String(value);
  const abs = Math.abs(value);
  return abs >= 100
    ? value.toFixed(1)
    : abs >= 1
      ? value.toFixed(2)
      : value.toFixed(3);
};

function compare(baselineFile, probeFile, print = console.log) {
  const baseline = JSON.parse(fs.readFileSync(baselineFile, "utf8"));
  const probe = JSON.parse(fs.readFileSync(probeFile, "utf8"));
  const a = baseline.summary;
  const b = probe.summary;
  print(
    `baseline: ${baselineFile} (${baseline.meta.profile}, probe=${baseline.meta.probe || "none"}, ${baseline.runs.length} runs)`,
  );
  print(
    `probe:    ${probeFile} (${probe.meta.profile}, probe=${probe.meta.probe || "none"}, ${probe.runs.length} runs)`,
  );
  if (baseline.meta.profile !== probe.meta.profile)
    print("WARNING: different profiles - the numbers are not comparable.");
  print("");
  print(
    "Only metrics whose medians differ are listed. `outside` = the probe median is outside the baseline's min-max over its runs; anything else is within run-to-run noise.",
  );
  print("");
  print(
    "| metric | baseline median (min-max) | probe median (min-max) | delta | delta % | |",
  );
  print("|---|---|---|---|---|---|");
  const keys = Object.keys(a).filter((key) => b[key]);
  for (const key of keys) {
    const x = a[key];
    const y = b[key];
    if (x.median === y.median) continue;
    const delta = y.median - x.median;
    const pct = x.median ? (delta / Math.abs(x.median)) * 100 : null;
    const outside = y.median < x.min || y.median > x.max;
    print(
      `| ${key} | ${fmt(x.median)} (${fmt(x.min)}-${fmt(x.max)}) | ${fmt(y.median)} (${fmt(y.min)}-${fmt(y.max)}) | ${fmt(round(delta, 4))} | ${pct === null ? "-" : fmt(round(pct, 1)) + "%"} | ${outside ? "outside" : ""} |`,
    );
  }
  const missing = Object.keys(a).filter((key) => !b[key]);
  const added = Object.keys(b).filter((key) => !a[key]);
  if (missing.length)
    print(`\nOnly in baseline: ${missing.slice(0, 40).join(", ")}`);
  if (added.length) print(`\nOnly in probe: ${added.slice(0, 40).join(", ")}`);
}

function report(outFile, files) {
  const lines = [];
  const print = (line = "") => lines.push(line);
  for (const file of files) {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    const n = data.runs.length;
    print(
      `## ${data.meta.profile} profile${data.meta.probe ? ` (probe=${data.meta.probe})` : ""}`,
    );
    print("");
    print(
      `Source: \`${path.basename(file)}\`, ${n} runs, ${data.meta.durationSeconds}s per scenario.`,
    );
    print(
      `Browser: ${data.runs[0].meta.browserVersion}. Host: ${data.runs[0].meta.host}.`,
    );
    print(`GL renderer: \`${data.runs[0].checks?.glRenderer}\`.`);
    print("");
    print(`### Every metric (${data.meta.profile})`);
    print("");
    print(
      `| metric | ${Array.from({ length: n }, (_, i) => `run ${i + 1}`).join(" | ")} | median | min-max | spread % of median |`,
    );
    print(`|---|${"---|".repeat(n)}---|---|---|`);
    for (const [key, s] of Object.entries(data.summary)) {
      const values = s.values.map(fmt);
      while (values.length < n) values.push("-");
      print(
        `| ${key} | ${values.join(" | ")} | ${fmt(s.median)} | ${fmt(s.min)}-${fmt(s.max)} | ${s.spreadPct === null ? "-" : s.spreadPct} |`,
      );
    }
    print("");
    for (const scenario of ["rest", "pan", "harvest"]) {
      if (!data.runs[0].alloc?.[scenario]) continue;
      for (const [kind, title] of [
        ["self", "allocating function (self size)"],
        ["appCaller", "nearest app-code (src/) frame on the stack"],
      ]) {
        print(
          `### Top 25 allocation call sites - ${data.meta.profile} / ${scenario} - by ${title}`,
        );
        print("");
        print(`| # | kB/s median | kB/s per run | site |`);
        print("|---|---|---|---|");
        summariseSites(data.runs, scenario, kind)
          .slice(0, 25)
          .forEach((row, index) => {
            print(
              `| ${index + 1} | ${fmt(row.median)} | ${row.values.map(fmt).join(" / ")} | \`${row.site.replace(/\|/g, "\\|")}\` |`,
            );
          });
        print("");
      }
    }
  }
  fs.writeFileSync(outFile, lines.join("\n") + "\n");
  console.log(`wrote ${outFile}`);
}

// ------------------------------------------------------------------- main
async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === "compare") {
    compare(argv[1], argv[2]);
    return;
  }
  if (argv[0] === "report") {
    report(argv[1], argv.slice(2));
    return;
  }
  const args = parseArgs(argv);
  const options = {
    profile: args.profile || "desktop",
    probe: typeof args.probe === "string" ? args.probe : "",
    runs: Number(args.runs || 1),
    out: typeof args.out === "string" ? args.out : "",
    url: typeof args.url === "string" ? args.url : "http://localhost:4173/",
    duration: Number(args.duration || 20),
    cpu: Number(args.cpu || 1),
    baseline: typeof args.baseline === "string" ? args.baseline : "",
    screenshot: typeof args.screenshot === "string" ? args.screenshot : "",
    verify: !!args.verify,
    unmuted: !!args.unmuted,
    "skip-alloc": !!args["skip-alloc"],
    "skip-leak": !!args["skip-leak"],
    "skip-audio": !!args["skip-audio"],
    "music-paused": !!args["music-paused"],
    attrib: !!args.attrib,
    "delay-url": typeof args["delay-url"] === "string" ? args["delay-url"] : "",
    scenarios:
      typeof args.scenarios === "string"
        ? args.scenarios
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : null,
  };
  for (const name of options.scenarios || []) {
    if (name !== "boot" && !ALL_SCENARIOS.includes(name))
      throw new Error(
        `unknown scenario "${name}" (${ALL_SCENARIOS.join(", ")}, boot)`,
      );
  }
  if (!PROFILES[options.profile])
    throw new Error(`unknown profile "${options.profile}"`);

  const runs = [];
  for (let i = 0; i < options.runs; i++) {
    // One browser at a time: each run launches and closes its own.
    const run = await runOnce(
      { ...options, screenshot: i === 0 ? options.screenshot : "" },
      i,
    );
    runs.push(run);
    if (options.out) {
      // Written after every run so a crash keeps what was measured.
      fs.writeFileSync(
        options.out,
        JSON.stringify({
          meta: { ...options, runsCompleted: runs.length },
          summary: summarise(runs),
          runs,
        }),
      );
    }
    if (i < options.runs - 1) await sleep(3000);
  }
  const output = {
    meta: { ...options, runsCompleted: runs.length },
    summary: summarise(runs),
    runs,
  };
  if (options.out) {
    fs.writeFileSync(options.out, JSON.stringify(output));
    console.error(`wrote ${options.out}`);
  } else if (options.verify) {
    const run = runs[0];
    console.log(
      JSON.stringify(
        {
          checks: run.checks,
          boot: run.boot,
          canvas: run.static.canvas,
          env: run.static.env,
          gameGl: run.static.gameGl,
          renderer: run.static.renderer,
          phaserTextures: run.static.phaserTextures,
          displayList: run.static.displayList,
          sceneCounts: run.static.sceneCounts,
          renderers: run.static.renderers,
          problems: run.problems,
          screenshot: run.screenshot,
        },
        null,
        1,
      ),
    );
  } else {
    console.log(JSON.stringify(output));
  }
  if (options.baseline && options.out) compare(options.baseline, options.out);
}

// The stats helpers are shared with the world rig
// (docs/plaza-performance/scripts/world-rig.js).
module.exports = {
  PROFILES,
  findChrome,
  summarise,
  compare,
  report,
  parseArgs,
  sleep,
  round,
  mean,
  median,
  dist,
  frameStats,
  heapSawtooth,
  mapFrame,
  aggregateAllocations,
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
