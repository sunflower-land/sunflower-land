/**
 * Attributes a V8 CPU profile (CDP Profiler.stop) to source functions via the
 * build's source maps, using the farm rig's frame mapper.
 *
 * Returns, per window:
 *   - selfMsPerSec: time spent in the function's own code
 *   - totalMsPerSec: time with the function anywhere on the stack (counted
 *     once per sample even when it recurses)
 *   - byBucket: self time by phaser / app / react / vendor / native
 * "ms per second" = sampled ms of main-thread JS per wall second, so dividing
 * by the frame rate gives ms per frame.
 */
const path = require("path");

const FARM = path.join(__dirname, "../../phaser-farm-migration/scripts/perf");
const { mapFrame, round } = require(path.join(FARM, "rig.js"));

async function aggregateCpu(profile, seconds) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes)
    for (const c of n.children || []) parent.set(c, n.id);

  // Self time per node from samples + timeDeltas (microseconds).
  const selfUs = new Map();
  const samples = profile.samples || [];
  const deltas = profile.timeDeltas || [];
  for (let i = 0; i < samples.length; i++) {
    const dt = deltas[i + 1] !== undefined ? deltas[i + 1] : 0;
    selfUs.set(samples[i], (selfUs.get(samples[i]) || 0) + Math.max(0, dt));
  }

  const frames = new Map();
  for (const n of profile.nodes) frames.set(n.id, await mapFrame(n.callFrame));

  const self = new Map();
  const total = new Map();
  const buckets = {};
  let all = 0;
  let idle = 0;
  const bump = (map, key, us) => map.set(key, (map.get(key) || 0) + us);
  for (const [id, us] of selfUs) {
    if (!us) continue;
    const frame = frames.get(id);
    const name = nodes.get(id).callFrame.functionName;
    if (name === "(idle)" || name === "(program)") {
      if (name === "(idle)") idle += us;
      continue;
    }
    all += us;
    bump(self, frame.label, us);
    // Builtins and natives: bucket by their nearest scripted caller.
    let owner = frame;
    let cursor = id;
    while (!nodes.get(cursor).callFrame.url && parent.has(cursor)) {
      cursor = parent.get(cursor);
      owner = frames.get(cursor);
    }
    const bucket =
      name === "(garbage collector)" ? "gc" : owner.bucket || "other";
    buckets[bucket] = (buckets[bucket] || 0) + us;
    // Inclusive: every distinct label on this sample's stack.
    const seen = new Set();
    for (let c = id; c !== undefined; c = parent.get(c)) {
      const label = frames.get(c).label;
      if (seen.has(label)) continue;
      seen.add(label);
      bump(total, label, us);
    }
  }

  const perSec = (us) => round(us / 1000 / seconds, 2);
  const top = (map, n) =>
    [...map.entries()]
      .filter(([label]) => label !== "(root)")
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([fn, us]) => ({
        fn,
        msPerSec: perSec(us),
        pct: round((us / Math.max(1, all)) * 100, 1),
      }));
  return {
    windowSeconds: round(seconds, 3),
    sampledJsMsPerSec: perSec(all),
    idleMsPerSec: perSec(idle),
    byBucketMsPerSec: Object.fromEntries(
      Object.entries(buckets)
        .sort((a, b) => b[1] - a[1])
        .map(([k, us]) => [k, perSec(us)]),
    ),
    self: top(self, 45),
    total: top(total, 60),
  };
}

module.exports = { aggregateCpu };
