/**
 * Time-based interpolation for other players (and their pets).
 *
 * Each remote position is stored with the time it arrived. Players are drawn
 * INTERPOLATION_DELAY_MS in the past, between the two snapshots either side of
 * that moment, so their motion is the same at any refresh rate and survives a
 * late or missing update. The old per-frame `Linear(current, target, 0.05)`
 * converged twice as fast at 120 Hz as at 60 Hz and lagged ~300 ms behind a
 * walking player.
 *
 * Pure: times are passed in (performance.now() in the scenes).
 */

export type Snapshot = {
  /** When the player was there, on this client's clock [retime]. */
  t: number;
  x: number;
  y: number;
  /** When it arrived, if that differs from `t`. */
  at?: number;
};

export type Sample = {
  x: number;
  y: number;
  /** Walking (or just stopped, within MOVING_HOLD_MS). */
  moving: boolean;
  /** The side the next position lies on; undefined when straight up/down. */
  facing?: "left" | "right";
};

/**
 * How far in the past players are drawn, in update intervals. A walker sends
 * a little slower than the room relays (once a frame past 100 ms: every
 * 117 ms at 60 fps), so about every seventh relay tick carries nothing for
 * them and their next position arrives 200 ms after the last. Measured on
 * the live Plaza: arrival gaps p50 100 ms, p95 201 ms, p99 224 ms. Drawing
 * 3 intervals back covers that gap after re-timing [retime]; at 1.5 every
 * such gap froze the walker for a few frames (about 70 times per minute of
 * walking, against 7 at 3, which are players really pausing).
 */
const DELAY_INTERVALS = 3;

/** How far in the past players are drawn, for positions every 100 ms. */
export const INTERPOLATION_DELAY_MS = 300;

/** Other clients send their position at most this often while walking. */
export const SEND_INTERVAL_MS = 100;

/**
 * A gap of this many update intervals before a snapshot means the player had
 * stopped (this leaves room for a late update or two).
 */
const RESUME_GAPS = 2.5;

/** Buffer cap: at 10 updates a second, well over the 1 s kept. */
export const MAX_SNAPSHOTS = 16;

/** Snapshots older than this (and not among the last two) are dropped. */
const KEEP_MS = 1000;

/**
 * A walker is still drawn walking this long after their last snapshot, so a
 * late update doesn't flick the walk cycle to idle and back.
 */
export const MOVING_HOLD_MS = 150;

/**
 * The timing in use. The defaults suit positions every SEND_INTERVAL_MS;
 * `configureInterpolation` adapts them when updates come less often (the
 * movement channel says how often it sends).
 */
const timing = {
  delayMs: INTERPOLATION_DELAY_MS,
  intervalMs: SEND_INTERVAL_MS,
  holdMs: MOVING_HOLD_MS,
};

/**
 * Set the timing for positions arriving every `intervalMs`: drawn
 * DELAY_INTERVALS in the past and held walking for 1.5, never less than the
 * defaults.
 */
export function configureInterpolation(intervalMs: number) {
  const interval =
    Number.isFinite(intervalMs) && intervalMs > 0
      ? intervalMs
      : SEND_INTERVAL_MS;
  timing.intervalMs = Math.max(interval, SEND_INTERVAL_MS);
  timing.delayMs = Math.max(
    INTERPOLATION_DELAY_MS,
    Math.round(interval * DELAY_INTERVALS),
  );
  timing.holdMs = Math.max(MOVING_HOLD_MS, Math.round(interval * 1.5));
}

export const interpolationTiming = () => ({ ...timing });

/** Movement under this many world px counts as standing still. */
const STILL_PX = 0.5;

/**
 * Time constant of the correction glide when something else moves a player
 * (a scene places them on a platform, a tween hops them). 325 ms matches the
 * old 5%-per-60 Hz-frame lerp: e^(-16.67 / 325) = 0.95.
 */
const OFFSET_TAU_MS = 325;

/** Arrival gaps averaged to find how often a walker's positions come. */
const RETIME_WINDOW = 8;

const arrivedAt = (snapshot: Snapshot) => snapshot.at ?? snapshot.t;

/**
 * When a position that arrived at `arrival` was really taken.
 *
 * The room relays positions on its own tick, so they arrive on a 100 ms
 * grid whatever rhythm the walker sent them in: seven steps 100 ms apart,
 * then one 200 ms late, each the same distance. Drawn by arrival time that
 * is a walk at 58 px/s which drops to 29 px/s for a fifth of a second,
 * about once a second. The walker's own rhythm is steady, so it is
 * recovered from the average arrival gap of the walk so far: each position
 * is timed one such period after the one before, kept within one relay
 * interval before its arrival.
 */
function retime(buffer: Snapshot[], arrival: number) {
  const last = buffer[buffer.length - 1];
  const resumeMs = timing.intervalMs * RESUME_GAPS;

  // The unbroken run of arrivals this one continues
  let first = buffer.length - 1;
  while (
    first > 0 &&
    buffer.length - first < RETIME_WINDOW &&
    arrivedAt(buffer[first]) - arrivedAt(buffer[first - 1]) <= resumeMs
  ) {
    first--;
  }
  const gaps = buffer.length - first;
  const mean = (arrival - arrivedAt(buffer[first])) / gaps;
  const period = Math.min(
    Math.max(mean, timing.intervalMs),
    timing.intervalMs * 2,
  );

  const estimate = last.t + period;
  return Math.min(arrival, Math.max(estimate, arrival - timing.intervalMs));
}

/**
 * Add a snapshot (`t` is when it arrived), dropping old ones. Out-of-order
 * snapshots are ignored.
 */
export function pushSnapshot(buffer: Snapshot[], arrived: Snapshot) {
  const last = buffer[buffer.length - 1];
  const arrival = arrived.t;
  if (last && arrival < arrivedAt(last)) return;

  let snapshot = arrived;
  if (last && arrival - arrivedAt(last) > timing.intervalMs * RESUME_GAPS) {
    // Setting off after standing still: they were still where they stood one
    // send interval ago. Without this the first step would be drawn as a
    // jump most of the way along, since the segment spans the whole wait.
    buffer.push({ t: arrival - timing.intervalMs, x: last.x, y: last.y });
  } else if (last) {
    const t = retime(buffer, arrival);
    if (t !== arrival)
      snapshot = { t, x: arrived.x, y: arrived.y, at: arrival };
  }

  buffer.push(snapshot);

  const cutoff = snapshot.t - KEEP_MS;
  let drop = 0;
  // Keep the last two whatever their age: the final segment still matters.
  while (drop < buffer.length - 2 && buffer[drop].t < cutoff) drop++;
  if (buffer.length - drop > MAX_SNAPSHOTS) {
    drop = buffer.length - MAX_SNAPSHOTS;
  }
  if (drop > 0) buffer.splice(0, drop);
}

/**
 * Where to draw the player at `now`: INTERPOLATION_DELAY_MS in the past.
 * Pass `out` to have it filled instead of a new object (it runs for every
 * player every frame).
 */
export function sampleSnapshots(
  buffer: Snapshot[],
  now: number,
  out: Sample = { x: 0, y: 0, moving: false },
): Sample {
  const renderAt = now - timing.delayMs;
  const last = buffer[buffer.length - 1];
  if (!last) {
    out.x = 0;
    out.y = 0;
    out.moving = false;
    out.facing = undefined;
    return out;
  }

  let x = last.x;
  let y = last.y;
  // Which way they face: the segment being drawn, else towards the latest
  let facingDx: number | undefined;

  if (renderAt <= buffer[0].t) {
    x = buffer[0].x;
    y = buffer[0].y;
  } else if (renderAt < last.t) {
    // Latest segment first: the render time is nearly always near the end.
    let index = buffer.length - 1;
    while (index > 0 && buffer[index - 1].t > renderAt) index--;
    const from = buffer[index - 1];
    const to = buffer[index];
    const span = to.t - from.t;
    const progress = span > 0 ? (renderAt - from.t) / span : 1;
    x = from.x + (to.x - from.x) * progress;
    y = from.y + (to.y - from.y) * progress;
    facingDx = to.x - from.x;
  }

  const dx = last.x - x;
  facingDx ??= dx;
  const ahead = Math.abs(dx) > STILL_PX || Math.abs(last.y - y) > STILL_PX;

  const previous = buffer[buffer.length - 2];
  const lastStepMoved =
    !!previous &&
    (Math.abs(last.x - previous.x) > STILL_PX ||
      Math.abs(last.y - previous.y) > STILL_PX);
  const holding = lastStepMoved && renderAt - last.t < timing.holdMs;

  out.x = x;
  out.y = y;
  out.moving = ahead || holding;
  out.facing =
    facingDx > STILL_PX ? "right" : facingDx < -STILL_PX ? "left" : undefined;
  return out;
}

/** Shrink a correction offset over `dtMs`, frame-rate independent. */
export function decayOffset(offset: number, dtMs: number) {
  const next = offset * Math.exp(-dtMs / OFFSET_TAU_MS);
  return Math.abs(next) < 0.01 ? 0 : next;
}

/**
 * The last snapshot is drawn and the walk hold is over: the sample is the
 * last snapshot, standing still, until a new one arrives. Lets the scene skip
 * sampling the many players who are standing about.
 */
export function isSettled(buffer: Snapshot[], now: number) {
  const last = buffer[buffer.length - 1];
  if (!last) return true;
  const renderAt = now - timing.delayMs;
  if (buffer.length === 1) return renderAt >= last.t;
  return renderAt >= last.t + timing.holdMs;
}
