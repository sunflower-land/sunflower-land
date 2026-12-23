import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  configureInterpolation,
  interpolationTiming,
  INTERPOLATION_DELAY_MS,
  MAX_SNAPSHOTS,
  MOVING_HOLD_MS,
  SEND_INTERVAL_MS,
  type Snapshot,
  decayOffset,
  isSettled,
  pushSnapshot,
  sampleSnapshots,
} from "./snapshotInterpolation";

const walk = (times: number[], step = 5): Snapshot[] =>
  times.map((t, index) => ({ t, x: 100 + index * step, y: 50 }));

describe("pushSnapshot", () => {
  it("appends a snapshot", () => {
    const buffer: Snapshot[] = [];
    pushSnapshot(buffer, { t: 0, x: 1, y: 2 });
    pushSnapshot(buffer, { t: 100, x: 3, y: 4 });

    expect(buffer).toEqual([
      { t: 0, x: 1, y: 2 },
      { t: 100, x: 3, y: 4 },
    ]);
  });

  it("drops snapshots older than one second, keeping the last two", () => {
    const buffer = walk([0, 100, 200]);
    pushSnapshot(buffer, { t: 1250, x: 0, y: 0 });

    // 0, 100 and 200 are all over 1 s old at 1250. After that long a wait
    // the player stood at x 110 until one send interval (100 ms) before
    // 1250, so the last two are that hold at 1150 and the new snapshot.
    expect(buffer.map((snapshot) => snapshot.t)).toEqual([1150, 1250]);
  });

  it("never holds more than MAX_SNAPSHOTS", () => {
    const buffer: Snapshot[] = [];
    for (let t = 0; t < 100; t++) pushSnapshot(buffer, { t, x: t, y: 0 });

    expect(buffer).toHaveLength(MAX_SNAPSHOTS);
    expect(buffer[buffer.length - 1].t).toBe(99);
  });

  it("starts a walk from standing still without a jump", () => {
    // Stood at x 100 since t 0; the first step of a walk arrives at t 2000.
    // Positions are sent every SEND_INTERVAL_MS while walking, so they left
    // x 100 at most that long before it arrived.
    const buffer: Snapshot[] = [{ t: 0, x: 100, y: 50 }];
    pushSnapshot(buffer, { t: 2000, x: 105, y: 50 });

    // (The t 0 snapshot is over 1 s old, so it is dropped.)
    expect(buffer).toEqual([
      { t: 2000 - SEND_INTERVAL_MS, x: 100, y: 50 },
      { t: 2000, x: 105, y: 50 },
    ]);
    // Halfway through the last interval, drawn halfway along.
    const halfway = 2000 - SEND_INTERVAL_MS / 2 + INTERPOLATION_DELAY_MS;
    expect(sampleSnapshots(buffer, halfway).x).toBeCloseTo(102.5);
  });

  it("re-times a walker whose positions arrive on the room's 100 ms grid", () => {
    // Sent every 116 ms (a 60 fps client), 5.8 px apart at 50 px/s. The
    // room relays every 100 ms, so each arrives at the next multiple of 100:
    // sent    37 153 269 385 501 617 733 849 965 1081 1197 1313 1429
    // arrive 100 200 300 400 600 700 800 900 1000 1100 1200 1400 1500
    // By arrival, the 400 -> 600 and 1200 -> 1400 steps are at half speed.
    const arrivals = [
      100, 200, 300, 400, 600, 700, 800, 900, 1000, 1100, 1200, 1400, 1500,
    ];
    const buffer: Snapshot[] = [];
    arrivals.forEach((t, index) =>
      pushSnapshot(buffer, { t, x: 100 + index * 5.8, y: 50 }),
    );

    // Arrival gaps are 100 or 200 ms. Re-timed, each step takes between 100
    // and 135 ms: within 20 ms of the 116 ms the walker sent at.
    const gaps = buffer.slice(1).map((s, index) => s.t - buffer[index].t);
    expect(gaps.length).toBeGreaterThanOrEqual(8);
    gaps.forEach((gap) => {
      expect(gap).toBeGreaterThanOrEqual(100);
      expect(gap).toBeLessThan(135);
    });

    // Never after it arrived, never more than one relay interval before
    buffer.forEach((snapshot) => {
      const arrival = snapshot.at ?? snapshot.t;
      expect(snapshot.t).toBeLessThanOrEqual(arrival);
      expect(snapshot.t).toBeGreaterThanOrEqual(arrival - 100);
    });
    // The late one (arrived 1400) is timed well before it arrived
    const late = buffer.find((snapshot) => snapshot.at === 1400);
    expect(late?.t).toBeLessThan(1350);
  });

  it("leaves positions that arrive at a steady 100 ms as they are", () => {
    const buffer: Snapshot[] = [];
    [0, 100, 200, 300, 400].forEach((t, index) =>
      pushSnapshot(buffer, { t, x: index * 5, y: 0 }),
    );

    expect(buffer).toEqual(
      walk([0, 100, 200, 300, 400], 5).map((s, i) => ({
        t: s.t,
        x: i * 5,
        y: 0,
      })),
    );
  });

  it("ignores a snapshot that arrives out of order", () => {
    const buffer = walk([0, 100]);
    pushSnapshot(buffer, { t: 50, x: 999, y: 999 });

    expect(buffer.map((snapshot) => snapshot.t)).toEqual([0, 100]);
  });
});

describe("sampleSnapshots", () => {
  it("renders INTERPOLATION_DELAY_MS in the past, between two snapshots", () => {
    // Three update intervals: covers the 200 ms arrival gap of a walker
    // whose position missed one relay tick, after re-timing.
    expect(INTERPOLATION_DELAY_MS).toBe(300);

    // Snapshots at x = 100 (t 0), 105 (t 100), 110 (t 200).
    const buffer = walk([0, 100, 200]);
    // Drawn delay behind now: at t 25, a quarter of the
    // way from 100 to 105 = 101.25.
    const now = 25 + INTERPOLATION_DELAY_MS;
    const sample = sampleSnapshots(buffer, now);

    expect(sample.x).toBeCloseTo(101.25);
    expect(sample.y).toBe(50);
  });

  it("gives the same position whatever the frame rate", () => {
    const buffer = walk([0, 100, 200, 300]);
    const at60: number[] = [];
    const at120: number[] = [];
    for (let frame = 0; frame <= 30; frame++) {
      at60.push(sampleSnapshots(buffer, 150 + frame * (1000 / 60)).x);
    }
    for (let frame = 0; frame <= 60; frame++) {
      at120.push(sampleSnapshots(buffer, 150 + frame * (1000 / 120)).x);
    }

    // Every 60 Hz frame lands on an even 120 Hz frame, at the same position.
    at60.forEach((x, frame) => expect(at120[frame * 2]).toBeCloseTo(x));
  });

  it("holds the oldest snapshot before the buffer starts", () => {
    const buffer = walk([1000, 1100]);
    expect(sampleSnapshots(buffer, 0).x).toBe(100);
  });

  it("holds the last snapshot after the buffer ends (no extrapolation)", () => {
    const buffer = walk([0, 100]);
    expect(sampleSnapshots(buffer, 5000).x).toBe(105);
  });

  it("works with a single snapshot", () => {
    const sample = sampleSnapshots([{ t: 0, x: 3, y: 4 }], 1000);
    expect(sample).toMatchObject({ x: 3, y: 4, moving: false });
  });

  it("reports moving while the render time is between two moving snapshots", () => {
    const buffer = walk([0, 100, 200]);
    expect(sampleSnapshots(buffer, 50 + INTERPOLATION_DELAY_MS).moving).toBe(
      true,
    );
  });

  it("keeps walking for MOVING_HOLD_MS after the last snapshot, then idles", () => {
    // A late update must not flick the walk cycle to idle and back.
    const buffer = walk([0, 100]);
    const lastSnapshotRendered = 100 + INTERPOLATION_DELAY_MS;

    expect(
      sampleSnapshots(buffer, lastSnapshotRendered + MOVING_HOLD_MS - 1).moving,
    ).toBe(true);
    expect(
      sampleSnapshots(buffer, lastSnapshotRendered + MOVING_HOLD_MS).moving,
    ).toBe(false);
  });

  it("is not moving when the snapshots do not move", () => {
    const buffer = walk([0, 100, 200], 0);
    expect(sampleSnapshots(buffer, 100 + INTERPOLATION_DELAY_MS).moving).toBe(
      false,
    );
  });

  it("faces the way the latest snapshot lies", () => {
    const right = walk([0, 100, 200]);
    expect(sampleSnapshots(right, 50 + INTERPOLATION_DELAY_MS).facing).toBe(
      "right",
    );

    const left = walk([0, 100, 200], -5);
    expect(sampleSnapshots(left, 50 + INTERPOLATION_DELAY_MS).facing).toBe(
      "left",
    );
  });

  it("faces the way the drawn segment goes, not the newest snapshot", () => {
    // Right to x=10, then back to x=0. Drawn at t=50: x=5, walking right.
    const buffer: Snapshot[] = [
      { t: 0, x: 0, y: 0 },
      { t: 100, x: 10, y: 0 },
      { t: 200, x: 0, y: 0 },
    ];
    const sample = sampleSnapshots(buffer, 50 + INTERPOLATION_DELAY_MS);
    expect(sample.x).toBe(5);
    expect(sample.facing).toBe("right");
  });

  it("has no facing when moving straight up or down", () => {
    const buffer: Snapshot[] = [
      { t: 0, x: 10, y: 0 },
      { t: 100, x: 10, y: 5 },
    ];
    expect(
      sampleSnapshots(buffer, 50 + INTERPOLATION_DELAY_MS).facing,
    ).toBeUndefined();
  });
});

describe("sampleSnapshots into a reused object", () => {
  it("fills and returns the object it is given", () => {
    const out = { x: 0, y: 0, moving: true, facing: undefined };
    const result = sampleSnapshots(walk([0, 100]), 10_000, out);

    expect(result).toBe(out);
    expect(out).toEqual({ x: 105, y: 50, moving: false, facing: undefined });
  });
});

describe("isSettled", () => {
  it("is settled once the last snapshot has been drawn and the walk hold is over", () => {
    const buffer = walk([0, 100]);
    const done = 100 + INTERPOLATION_DELAY_MS + MOVING_HOLD_MS;

    expect(isSettled(buffer, done - 1)).toBe(false);
    expect(isSettled(buffer, done)).toBe(true);
    // Settled means: drawn at the last snapshot, standing still.
    expect(sampleSnapshots(buffer, done)).toMatchObject({
      x: 105,
      moving: false,
    });
  });

  it("is settled with a single snapshot once it is drawn", () => {
    expect(isSettled([{ t: 0, x: 1, y: 1 }], INTERPOLATION_DELAY_MS)).toBe(
      true,
    );
  });
});

describe("decayOffset", () => {
  it("shrinks an offset by time, the same at any frame rate", () => {
    let at60 = 30;
    for (let frame = 0; frame < 60; frame++)
      at60 = decayOffset(at60, 1000 / 60);
    let at120 = 30;
    for (let frame = 0; frame < 120; frame++)
      at120 = decayOffset(at120, 1000 / 120);

    expect(at60).toBeCloseTo(at120);
    expect(at60).toBeLessThan(30 * 0.1);
  });

  it("matches the old 5%-per-frame glide at 60 Hz", () => {
    // The old code moved 5% of the way each 60 Hz frame: 0.95 left per frame.
    expect(decayOffset(100, 1000 / 60)).toBeCloseTo(95, 1);
  });

  it("snaps a tiny offset to zero", () => {
    expect(decayOffset(0.001, 16)).toBe(0);
    expect(decayOffset(-0.001, 16)).toBe(0);
  });
});

describe("configureInterpolation", () => {
  afterEach(() => configureInterpolation(SEND_INTERVAL_MS));

  it("keeps the defaults for updates every 100 ms", () => {
    configureInterpolation(100);
    expect(interpolationTiming()).toEqual({
      delayMs: INTERPOLATION_DELAY_MS,
      intervalMs: SEND_INTERVAL_MS,
      holdMs: MOVING_HOLD_MS,
    });
  });

  it("draws further in the past when updates come every 200 ms", () => {
    configureInterpolation(200);
    // 3 intervals behind, walking held for 1.5
    expect(interpolationTiming()).toEqual({
      delayMs: 600,
      intervalMs: 200,
      holdMs: 300,
    });

    // 600 ms behind: halfway between snapshots at 0 and 200
    const buffer = [
      { t: 0, x: 0, y: 0 },
      { t: 200, x: 10, y: 0 },
    ];
    expect(sampleSnapshots(buffer, 700).x).toBe(5);
    // Still walking 250 ms after the last snapshot is drawn
    expect(sampleSnapshots(buffer, 200 + 600 + 250).moving).toBe(true);
    expect(isSettled(buffer, 200 + 600 + 250)).toBe(false);
    expect(isSettled(buffer, 200 + 600 + 300)).toBe(true);
  });

  it("never draws closer than the default for faster updates", () => {
    configureInterpolation(50);
    expect(interpolationTiming().delayMs).toBe(INTERPOLATION_DELAY_MS);
    expect(interpolationTiming().holdMs).toBe(MOVING_HOLD_MS);
  });

  it("treats a 450 ms pause at 200 ms updates as walking on", () => {
    configureInterpolation(200);
    const buffer = [{ t: 0, x: 0, y: 0 }];
    pushSnapshot(buffer, { t: 450, x: 10, y: 0 });
    // No hold point inserted: 450 ms is within 2.5 intervals of 200 ms
    expect(buffer).toHaveLength(2);
  });
});
