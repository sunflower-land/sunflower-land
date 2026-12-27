import { describe, expect, it } from "vite-plus/test";
import {
  type ABTest,
  abTestBucket,
  assignABTestVariant,
  getActiveABTestVariants,
  isEligibleForABTest,
} from "./abTests";

const DAY_MS = 24 * 60 * 60 * 1000;

const TEST: ABTest = {
  variants: { control: 1, treatment: 1 },
  startAt: "2026-12-01T00:00:00.000Z",
  endAt: "2026-12-31T00:00:00.000Z",
  audience: "all",
};

describe("abTestBucket", () => {
  // Pinned to the same numbers as the API copy (domain/game/lib/abTests.test.ts):
  // a drift between the two hashes would show players one variant while the
  // server stamps their analytics with another.
  it("is a stable FNV-1a hash of the test key and farm id", () => {
    // Worked out separately (FNV-1a over the UTF-8 bytes, then % 10000).
    expect(abTestBucket("newTutorial", 1)).toBe(8366);
    expect(abTestBucket("newTutorial", 123456)).toBe(6892);
    expect(abTestBucket("vipPricing", 123456)).toBe(4723);
  });

  it("stays inside 0-9999", () => {
    for (let farmId = 1; farmId < 2000; farmId++) {
      const bucket = abTestBucket("newTutorial", farmId);
      expect(bucket).toBeGreaterThanOrEqual(0);
      expect(bucket).toBeLessThan(10000);
    }
  });
});

describe("assignABTestVariant", () => {
  it("gives a farm the same variant every time", () => {
    const first = assignABTestVariant({
      key: "newTutorial",
      test: TEST,
      farmId: 42,
    });
    for (let i = 0; i < 5; i++) {
      expect(
        assignABTestVariant({ key: "newTutorial", test: TEST, farmId: 42 }),
      ).toBe(first);
    }
  });

  it("splits farms close to the weights", () => {
    const counts: Record<string, number> = {};
    const test: ABTest = { ...TEST, variants: { a: 3, b: 1 } };
    for (let farmId = 1; farmId <= 20000; farmId++) {
      const variant = assignABTestVariant({ key: "weights", test, farmId });
      counts[variant] = (counts[variant] ?? 0) + 1;
    }
    // 75% / 25% of 20,000 = 15,000 / 5,000, within 2 points either way.
    expect(counts.a).toBeGreaterThan(14600);
    expect(counts.a).toBeLessThan(15400);
    expect(counts.b).toBeGreaterThan(4600);
    expect(counts.b).toBeLessThan(5400);
  });

  it("never assigns a zero-weight variant", () => {
    const test: ABTest = { ...TEST, variants: { off: 0, on: 1 } };
    for (let farmId = 1; farmId <= 500; farmId++) {
      expect(assignABTestVariant({ key: "zero", test, farmId })).toBe("on");
    }
  });
});

describe("isEligibleForABTest", () => {
  const start = Date.parse(TEST.startAt);

  it("is off before the start and after the end", () => {
    const farmCreatedAt = start - 10 * DAY_MS;
    expect(
      isEligibleForABTest({ test: TEST, farmCreatedAt, now: start - 1 }),
    ).toBe(false);
    expect(isEligibleForABTest({ test: TEST, farmCreatedAt, now: start })).toBe(
      true,
    );
    expect(
      isEligibleForABTest({
        test: TEST,
        farmCreatedAt,
        now: Date.parse(TEST.endAt as string),
      }),
    ).toBe(false);
  });

  it("only takes farms created after the start for a new-player test", () => {
    const test: ABTest = { ...TEST, audience: "new" };
    const now = start + 5 * DAY_MS;
    expect(isEligibleForABTest({ test, farmCreatedAt: start - 1, now })).toBe(
      false,
    );
    expect(isEligibleForABTest({ test, farmCreatedAt: start, now })).toBe(true);
  });
});

describe("a paused test", () => {
  // Every weight at 0 is how a test is paused: nobody is in it, and nothing
  // that stamps variants (the hourly player_days rollup) may throw.
  const paused: ABTest = { ...TEST, variants: { control: 0, treatment: 0 } };
  const now = Date.parse("2026-12-10T00:00:00.000Z");

  it("is not eligible", () => {
    expect(isEligibleForABTest({ test: paused, farmCreatedAt: 0, now })).toBe(
      false,
    );
  });

  it("is left out of a farm's variants instead of throwing", () => {
    expect(
      getActiveABTestVariants({
        tests: { paused },
        farmId: 7,
        farmCreatedAt: 0,
        now,
      }),
    ).toEqual({});
  });
});

describe("getActiveABTestVariants", () => {
  it("lists the variant of every test the farm is in", () => {
    const tests = {
      live: TEST,
      ended: { ...TEST, endAt: "2026-12-02T00:00:00.000Z" },
      newOnly: { ...TEST, audience: "new" as const },
    };
    const now = Date.parse("2026-12-10T00:00:00.000Z");
    const variants = getActiveABTestVariants({
      tests,
      farmId: 7,
      farmCreatedAt: Date.parse("2026-11-01T00:00:00.000Z"),
      now,
    });
    expect(Object.keys(variants)).toEqual(["live"]);
    expect(variants.live).toBe(
      assignABTestVariant({ key: "live", test: TEST, farmId: 7 }),
    );
  });
});
