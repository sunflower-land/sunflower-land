/**
 * A/B tests: the server and the client each work out a farm's variant from
 * the farm id, so nothing is stored on the farm and a player sees the same
 * variant on every device.
 *
 * Not the same thing as the opt-in Experiments a player toggles in Settings.
 * An A/B test is decided for the player.
 *
 * Mirrored in the API at `domain/game/lib/abTests.ts`. Both copies must hold
 * the same tests and the same hash, or a player is shown one variant while
 * their analytics are stamped with another.
 *
 * Analytics: every `player_days` and `player_milestones` row a farm writes
 * while a test is live carries `{ [testKey]: variant }`. A player counts in
 * the results once an `abtest.exposed` milestone records that they reached
 * the tested feature: call `analyticsEvents.exposeABTest(key)` where the
 * tested feature first shows.
 */

export type ABTest = {
  /** Variant name -> relative weight. A weight of 0 switches a variant off. */
  variants: Record<string, number>;
  /** ISO time the test starts assigning. */
  startAt: string;
  /** ISO time it stops. Leave out while the end is undecided. */
  endAt?: string;
  /**
   * `all`: every farm. `new`: only farms created at or after `startAt`, which
   * keeps players who already knew the old flow out of the comparison.
   */
  audience: "all" | "new";
};

/**
 * Live and recent tests, keyed by a short camelCase name. Delete a test's
 * entry, and its losing branch, once the result is read.
 */
export const AB_TESTS: Record<string, ABTest> = {};

const BUCKETS = 10000;

/**
 * FNV-1a, 32 bit, over `${key}:${farmId}`, reduced to 0-9999. Salting with
 * the test key keeps one test's split independent of every other test's.
 */
export function abTestBucket(key: string, farmId: number): number {
  const input = `${key}:${farmId}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % BUCKETS;
}

export function assignABTestVariant({
  key,
  test,
  farmId,
}: {
  key: string;
  test: ABTest;
  farmId: number;
}): string {
  const variants = Object.entries(test.variants).filter(([, w]) => w > 0);
  const total = variants.reduce((sum, [, w]) => sum + w, 0);
  const point = (abTestBucket(key, farmId) / BUCKETS) * total;

  let cumulative = 0;
  for (const [name, weight] of variants) {
    cumulative += weight;
    if (point < cumulative) return name;
  }
  return variants[variants.length - 1][0];
}

export function isEligibleForABTest({
  test,
  farmCreatedAt,
  now,
}: {
  test: ABTest;
  farmCreatedAt: number;
  now: number;
}): boolean {
  // Every weight at 0 pauses a test: nobody is in it.
  if (!Object.values(test.variants).some((weight) => weight > 0)) return false;
  const start = Date.parse(test.startAt);
  if (now < start) return false;
  if (test.endAt && now >= Date.parse(test.endAt)) return false;
  if (test.audience === "new" && farmCreatedAt < start) return false;
  return true;
}

/** The variant of every test this farm is in at `now`. Empty when none. */
export function getActiveABTestVariants({
  farmId,
  farmCreatedAt,
  now,
  tests = AB_TESTS,
}: {
  farmId: number;
  farmCreatedAt: number;
  now: number;
  tests?: Record<string, ABTest>;
}): Record<string, string> {
  const variants: Record<string, string> = {};
  for (const [key, test] of Object.entries(tests)) {
    if (isEligibleForABTest({ test, farmCreatedAt, now })) {
      variants[key] = assignABTestVariant({ key, test, farmId });
    }
  }
  return variants;
}

/** One test's variant for this farm, or undefined when the farm is not in it. */
export function getABTestVariant({
  key,
  farmId,
  farmCreatedAt,
  now,
  tests = AB_TESTS,
}: {
  key: string;
  farmId: number;
  farmCreatedAt: number;
  now: number;
  tests?: Record<string, ABTest>;
}): string | undefined {
  const test = tests[key];
  if (!test || !isEligibleForABTest({ test, farmCreatedAt, now })) {
    return undefined;
  }
  return assignABTestVariant({ key, test, farmId });
}
