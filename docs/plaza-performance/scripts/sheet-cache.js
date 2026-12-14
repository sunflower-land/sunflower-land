/**
 * Disk cache for Bumpkin and pet sprite sheets, installed as a Playwright
 * route by world-rig.js (`--sheets cache`, the default).
 *
 * A crowd of N distinct outfits asks the animation service for 2N sheets at
 * once on join. The service answers a burst that size with errors after the
 * first few dozen, so most players would stay silhouettes and the run would
 * measure the failures, not the rendering. The cache fetches each sheet once,
 * a few at a time, retrying with back-off, keeps it on disk, and serves every
 * later request locally. A warm cache makes runs repeatable; join timings then
 * exclude network time (say so when quoting them). `--sheets network` turns
 * the cache off to measure the real network path.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Requests the cache serves: animation-service sheets and NFT pet sheets. */
const isSheet = (url) =>
  url.includes("/animate/") ||
  /sunflower-land\.com\/sheets\/\d+\.webp/.test(url);

function createSheetCache({ dir, concurrency = 3, maxAttempts = 8 }) {
  fs.mkdirSync(dir, { recursive: true });
  const stats = {
    hits: 0,
    fetched: 0,
    retries: 0,
    failed: 0,
    throttled: 0,
  };
  let active = 0;
  const queue = [];
  const inflight = new Map();

  const acquire = () =>
    new Promise((resolve) => {
      if (active < concurrency) {
        active++;
        resolve();
      } else queue.push(resolve);
    });
  const release = () => {
    const next = queue.shift();
    if (next) next();
    else active--;
  };

  const fileFor = (url) =>
    path.join(dir, crypto.createHash("sha1").update(url).digest("hex"));

  const read = (url) => {
    const file = fileFor(url);
    if (!fs.existsSync(file + ".json")) return null;
    const meta = JSON.parse(fs.readFileSync(file + ".json", "utf8"));
    return { ...meta, body: fs.readFileSync(file) };
  };

  const fetchOnce = async (url) => {
    await acquire();
    try {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        let response;
        try {
          response = await fetch(url);
        } catch (e) {
          stats.retries++;
          await sleep(1000 * attempt);
          continue;
        }
        if (response.status === 429 || response.status >= 500) {
          if (response.status === 429) stats.throttled++;
          stats.retries++;
          const retryAfter = Number(response.headers.get("retry-after"));
          await sleep(
            Number.isFinite(retryAfter) && retryAfter > 0
              ? retryAfter * 1000
              : 2000 * attempt,
          );
          continue;
        }
        const body = Buffer.from(await response.arrayBuffer());
        const meta = {
          status: response.status,
          contentType: response.headers.get("content-type") || "image/webp",
        };
        if (response.status === 200) {
          const file = fileFor(url);
          fs.writeFileSync(file, body);
          fs.writeFileSync(file + ".json", JSON.stringify({ url, ...meta }));
          stats.fetched++;
        } else stats.failed++;
        return { ...meta, body };
      }
      stats.failed++;
      return null;
    } finally {
      release();
    }
  };

  const get = (url) => {
    const cached = read(url);
    if (cached) {
      stats.hits++;
      return Promise.resolve(cached);
    }
    if (!inflight.has(url))
      inflight.set(
        url,
        fetchOnce(url).finally(() => inflight.delete(url)),
      );
    return inflight.get(url);
  };

  /** Install on a Playwright BrowserContext. */
  const install = async (context) => {
    await context.route(
      (url) => isSheet(url.href),
      async (route) => {
        const request = route.request();
        if (request.method() !== "GET") return route.continue();
        const origin = request.headers().origin || "*";
        const entry = await get(request.url());
        if (!entry) return route.abort("failed");
        return route.fulfill({
          status: entry.status,
          contentType: entry.contentType,
          body: entry.body,
          headers: {
            "access-control-allow-origin": origin,
            "cache-control": "public, max-age=2678400",
          },
        });
      },
    );
  };

  return { install, stats, isSheet };
}

module.exports = { createSheetCache, isSheet };
