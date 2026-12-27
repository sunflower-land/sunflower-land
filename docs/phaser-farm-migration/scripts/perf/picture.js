/**
 * Before/after PICTURE CHECK for the perf probes: does a probe change what
 * the player sees beyond its intended effect?
 *
 *   node picture.js --profile phone|desktop|... --probes a,b+c,d@landscape
 *                   --out <dir> [--url http://localhost:4173/]
 *
 * Each entry is a probe name (`a`), a combination (`b+c` -> ?probe=b,c) and
 * optionally `@setup` for the camera view it needs: none (default), hover,
 * landscape, modal, route, home, barn, henhouse, interior, zoomout.
 *
 * Per setup it captures the baseline TWICE (no probe): the pixels that differ
 * between those two are the noise floor (moving clouds, bees, walkers). Then
 * one capture per probe, each in its own fresh context, same boot, same
 * settle, same camera (centred on the island), same freeze (animations to
 * frame 0 and paused, tweens and the scene clock paused, loop asleep) and
 * Math.random seeded. Writes <out>/<probe>/{base.png,probe.png,diff.png}
 * and <out>/results.json with % changed pixels, % changed outside the
 * noise mask, and the page errors seen.
 *
 * Needs playwright-core and pngjs on NODE_PATH (pngjs is in the repo's
 * node_modules). One headless browser at a time; this script keeps one
 * browser for the whole list.
 */
const fs = require("fs");
const path = require("path");
const { PNG } = require("pngjs");
const { PROFILES, findChrome } = require("./rig");
const rigInit = require("./rig-page");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--"))
      args[argv[i].slice(2)] = true;
    else args[argv[i++].slice(2)] = next;
  }
  return args;
}

// Console noise present on every art-mode load (see RIG.md).
const KNOWN_NOISE =
  /localhost:2567|AU-002|Failed to construct 'URL'|web3modal|analytics|MoonForge|No project ID is configured|manifest\.webmanifest|ERR_CONNECTION_REFUSED|status of 4\d\d|net::ERR/i;

function seededRandomInit() {
  let seed = 0x2f6e2b1;
  Math.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

async function capture(browser, options, probeList, setup, file) {
  const profile = PROFILES[options.profile];
  const context = await browser.newContext({
    ...profile,
    serviceWorkers: "block",
  });
  await context.addInitScript(rigInit, { profile: options.profile });
  await context.addInitScript(seededRandomInit);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => {
    const text = String(error.message || error);
    if (!KNOWN_NOISE.test(text))
      errors.push("pageerror: " + text.slice(0, 200));
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (!KNOWN_NOISE.test(text))
      errors.push("console.error: " + text.slice(0, 200));
  });
  const fixture = require("./fixture").build();
  const query =
    fixture.query +
    (probeList.length
      ? `&probe=${encodeURIComponent(probeList.join(","))}`
      : "");
  await page.goto(`${options.url}?${query}#/`, { waitUntil: "commit" });
  await page.waitForFunction(
    () =>
      performance
        .getEntriesByType("mark")
        .some((m) => m.name === "farm:cover-lift"),
    null,
    { timeout: 60000 },
  );
  // Settle as rig.js does: textures + display list unchanged for 4 s.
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
  const recentre = () =>
    page.evaluate(() => {
      const scene = window.__farmScene;
      if (scene && scene.cameras && scene.cameras.main)
        scene.cameras.main.centerOn(0, 0);
    });
  await recentre();
  await sleep(1500);
  const hop = async (hash) => {
    const before = await page.evaluate(
      () =>
        performance
          .getEntriesByType("mark")
          .filter((m) => m.name.startsWith("farm:scene-ready")).length,
    );
    await page.evaluate((h) => (location.hash = h), hash);
    await page
      .waitForFunction(
        (n) =>
          performance
            .getEntriesByType("mark")
            .filter((m) => m.name.startsWith("farm:scene-ready")).length > n,
        before,
        { timeout: 15000 },
      )
      .catch(() => errors.push(`setup: ${hash} never reached scene-ready`));
    await sleep(4000);
  };
  const setupInfo = {};
  if (setup === "hover") {
    const targets = await page.evaluate(() => __rig.hoverTargets(200));
    const size = profile.viewport;
    targets.sort(
      (a, b) =>
        Math.hypot(a.x - size.width / 2, a.y - size.height / 2) -
        Math.hypot(b.x - size.width / 2, b.y - size.height / 2),
    );
    if (targets[0]) {
      await page.mouse.move(targets[0].x, targets[0].y);
      setupInfo.hover = targets[0];
    } else errors.push("setup: no hover target");
    await sleep(800);
  } else if (setup === "landscape") {
    await page.evaluate(() =>
      window.__farmBridge.dispatch({ type: "LANDSCAPE", location: "farm" }),
    );
    await sleep(2500);
    const target = await page.evaluate(() => __rig.dragTarget());
    if (target) {
      if (profile.hasTouch) await page.touchscreen.tap(target.x, target.y);
      else await page.mouse.click(target.x, target.y);
      setupInfo.selected = target.name;
    } else errors.push("setup: nothing to select");
    await sleep(1500);
  } else if (setup === "prefx") {
    // Centre on the first object carrying a preFX colour matrix.
    setupInfo.prefx = await page.evaluate(() => {
      const scene = window.__farmScene;
      const all = [];
      const visit = (list) =>
        list.forEach((o) => {
          all.push(o);
          if (o.list && Array.isArray(o.list)) visit(o.list);
        });
      visit(scene.children.list);
      // Under nofx/nogray nothing carries preFX: fall back to a fixed spot,
      // recorded on the baseline, by name.
      const key = "__pictureFocus";
      let target = all.find(
        (o) => o.preFX && o.preFX.list && o.preFX.list.length,
      );
      const stored = localStorage.getItem(key);
      if (target) {
        const b = target.getBounds();
        localStorage.setItem(key, JSON.stringify([b.centerX, b.centerY]));
        scene.cameras.main.centerOn(b.centerX, b.centerY);
        return [b.centerX, b.centerY];
      }
      return stored ? JSON.parse(stored) : null;
    });
    if (!setupInfo.prefx) setupInfo.prefx = options.prefxFocus || null;
    if (setupInfo.prefx) {
      options.prefxFocus = setupInfo.prefx;
      await page.evaluate(
        ([x, y]) => window.__farmScene.cameras.main.centerOn(x, y),
        setupInfo.prefx,
      );
    } else errors.push("setup: no preFX object and no stored focus");
    await sleep(1500);
  } else if (setup === "modal") {
    await page.evaluate(() => window.__farmBridge.farmModal.open("market"));
    await sleep(1500);
  } else if (setup === "route") {
    await page.evaluate(() => (location.hash = "#/marketplace"));
    await sleep(3000);
  } else if (setup === "home" || setup === "barn" || setup === "interior") {
    await hop(`#/${setup}`);
  } else if (setup === "henhouse") {
    await hop("#/hen-house");
  } else if (setup === "zoomout") {
    await page.evaluate(() => window.__farmScene.farmCamera.setUserZoom(0.5));
    await sleep(1500);
  }
  // Freeze everything that moves, then stop the loop on a drawn frame.
  const frozen = await page.evaluate(async () => {
    const game = window.__farmGame;
    const scene = window.__farmScene;
    if (!game || !scene) return false;
    game.anims.pauseAll();
    const visit = (list) => {
      for (const object of list) {
        if (object.anims && object.anims.currentAnim) {
          try {
            object.anims.pause(object.anims.currentAnim.frames[0]);
          } catch (e) {
            // ignore
          }
        }
        if (object.list && Array.isArray(object.list)) visit(object.list);
      }
    };
    visit(scene.children.list);
    scene.tweens.pauseAll();
    scene.time.paused = true;
    // DOM (HUD) CSS animations too, at t=0, so their phase is not noise.
    try {
      document.getAnimations().forEach((animation) => {
        animation.pause();
        animation.currentTime = 0;
      });
    } catch (e) {
      // older engines
    }
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    );
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    );
    game.loop.sleep();
    return true;
  });
  await sleep(300);
  await page.screenshot({ path: file });
  const probeStats = await page.evaluate(() =>
    window.__probeStats ? { ...window.__probeStats } : null,
  );
  await context.close();
  return { errors: [...new Set(errors)], frozen, setupInfo, probeStats };
}

const read = (file) => PNG.sync.read(fs.readFileSync(file));

/** Pixels whose max channel difference exceeds 24. */
function diffMask(a, b) {
  const n = a.width * a.height;
  const mask = new Uint8Array(n);
  if (a.width !== b.width || a.height !== b.height) return null;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const d = Math.max(
      Math.abs(a.data[o] - b.data[o]),
      Math.abs(a.data[o + 1] - b.data[o + 1]),
      Math.abs(a.data[o + 2] - b.data[o + 2]),
    );
    if (d > 24) mask[i] = 1;
  }
  return mask;
}
function dilate(mask, width, height, r) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < width && yy < height)
            out[yy * width + xx] = 1;
        }
    }
  return out;
}
function writeDiff(base, mask, noise, file) {
  const png = new PNG({ width: base.width, height: base.height });
  for (let i = 0; i < base.width * base.height; i++) {
    const o = i * 4;
    const grey =
      Math.round((base.data[o] + base.data[o + 1] + base.data[o + 2]) / 3 / 3) +
      40;
    if (mask[i] && !(noise && noise[i])) {
      png.data[o] = 255;
      png.data[o + 1] = 0;
      png.data[o + 2] = 0;
    } else if (mask[i]) {
      png.data[o] = 255;
      png.data[o + 1] = 200;
      png.data[o + 2] = 0;
    } else {
      png.data[o] = grey;
      png.data[o + 1] = grey;
      png.data[o + 2] = grey;
    }
    png.data[o + 3] = 255;
  }
  fs.writeFileSync(file, PNG.sync.write(png));
}
const count = (mask, except) => {
  let n = 0;
  for (let i = 0; i < mask.length; i++)
    if (mask[i] && !(except && except[i])) n++;
  return n;
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const options = {
    profile: args.profile || "phone",
    url: typeof args.url === "string" ? args.url : "http://localhost:4173/",
    out: args.out,
  };
  if (!options.out) throw new Error("--out <dir> is required");
  const entries = String(args.probes || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => {
      const [names, setup = "none"] = entry.split("@");
      return {
        label: entry.replace(/[+@]/g, "_"),
        probes: names.split("+"),
        setup,
      };
    });
  fs.mkdirSync(options.out, { recursive: true });
  const resultsFile = path.join(options.out, `results-${options.profile}.json`);
  const results = fs.existsSync(resultsFile)
    ? JSON.parse(fs.readFileSync(resultsFile, "utf8"))
    : {};

  const { chromium } = require("playwright-core");
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: [
      "--mute-audio",
      "--use-angle=metal",
      "--enable-gpu",
      "--ignore-gpu-blocklist",
    ],
  });
  const baseDir = path.join(options.out, `_baseline-${options.profile}`);
  fs.mkdirSync(baseDir, { recursive: true });
  // Warm-up, discarded: the first load in a fresh browser differs from the
  // rest (font / HTTP cache), which made it a poor reference.
  await capture(
    browser,
    options,
    [],
    "none",
    path.join(baseDir, "warmup.png"),
  ).catch(() => {});
  const bases = {};
  const baseFor = async (setup) => {
    if (bases[setup]) return bases[setup];
    const f1 = path.join(baseDir, `${setup}-1.png`);
    const f2 = path.join(baseDir, `${setup}-2.png`);
    const c1 = await capture(browser, options, [], setup, f1);
    const c2 = await capture(browser, options, [], setup, f2);
    const a = read(f1);
    const b = read(f2);
    const noiseRaw = diffMask(a, b);
    const noise = dilate(noiseRaw, a.width, a.height, 4);
    const pct = (100 * count(noiseRaw)) / noiseRaw.length;
    writeDiff(a, noiseRaw, null, path.join(baseDir, `${setup}-noise.png`));
    bases[setup] = {
      file: f1,
      png: a,
      noise,
      noisePct: pct,
      errors: [...c1.errors, ...c2.errors],
    };
    console.error(
      `[${options.profile}] baseline ${setup}: noise ${pct.toFixed(3)}%`,
    );
    return bases[setup];
  };
  try {
    for (const entry of entries) {
      const base = await baseFor(entry.setup);
      const dir = path.join(options.out, entry.label);
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${options.profile}-probe.png`);
      let shot;
      try {
        shot = await capture(browser, options, entry.probes, entry.setup, file);
      } catch (error) {
        results[entry.label] = {
          probes: entry.probes,
          setup: entry.setup,
          profile: options.profile,
          failed: String(error.message || error).slice(0, 300),
        };
        console.error(
          `[${options.profile}] ${entry.label}: FAILED ${results[entry.label].failed}`,
        );
        fs.writeFileSync(resultsFile, JSON.stringify(results, null, 1));
        for (const ctx of browser.contexts()) await ctx.close().catch(() => {});
        continue;
      }
      fs.copyFileSync(base.file, path.join(dir, `${options.profile}-base.png`));
      const p = read(file);
      const mask = diffMask(base.png, p);
      const total = mask.length;
      const changed = count(mask);
      const outside = count(mask, base.noise);
      writeDiff(
        base.png,
        mask,
        base.noise,
        path.join(dir, `${options.profile}-diff.png`),
      );
      results[entry.label] = {
        probes: entry.probes,
        setup: entry.setup,
        profile: options.profile,
        changedPct: +((100 * changed) / total).toFixed(3),
        changedOutsideNoisePct: +((100 * outside) / total).toFixed(3),
        noiseFloorPct: +base.noisePct.toFixed(3),
        errors: shot.errors,
        baselineErrors: base.errors,
        probeStats: shot.probeStats,
        setupInfo: shot.setupInfo,
        frozen: shot.frozen,
      };
      console.error(
        `[${options.profile}] ${entry.label}: changed ${results[entry.label].changedPct}% (outside noise ${results[entry.label].changedOutsideNoisePct}%, floor ${results[entry.label].noiseFloorPct}%)` +
          (shot.errors.length ? ` ERRORS: ${shot.errors.join(" | ")}` : ""),
      );
      fs.writeFileSync(resultsFile, JSON.stringify(results, null, 1));
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
