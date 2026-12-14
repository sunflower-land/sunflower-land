/**
 * Bookkeeping for Bumpkin outfit sheets in the world, with no Phaser in it
 * [BumpkinContainer, outfitSheets.ts].
 *
 * - Loading: requests wait in a queue ordered by priority (distance to the
 *   local player, lower first) and at most `concurrency` load at once.
 *   Forced requests (the local player, NPCs) go first and don't count
 *   toward the cap.
 * - Release: every drawing that wears an outfit holds a reference. An
 *   outfit nobody wears is freed after `graceMs`, or straight away (least
 *   recently released first) when other outfits are waiting at the cap.
 */
export type OutfitLedgerOptions = {
  /** How long an outfit nobody wears is kept, in case they come back. */
  graceMs: number;
  /** Loaded (or loading) outfits, not counting forced ones in use. */
  cap: number;
  /** Sheets loading at once. */
  concurrency: number;
};

type Entry = {
  refs: number;
  state: "idle" | "pending" | "loading" | "loaded";
  priority: number;
  /** Requested ahead of the queue and outside the cap, while in use. */
  forced: boolean;
  /** When the last reference went; undefined while in use. */
  releasedAt?: number;
  /** Request order, to break priority ties. */
  order: number;
};

export class OutfitLedger {
  private entries = new Map<string, Entry>();
  private requests = 0;

  constructor(private options: OutfitLedgerOptions) {}

  public setOptions(options: Partial<OutfitLedgerOptions>) {
    this.options = { ...this.options, ...options };
  }

  public acquire(key: string) {
    const entry = this.entry(key);
    entry.refs++;
    entry.releasedAt = undefined;
  }

  public release(key: string, now: number) {
    const entry = this.entries.get(key);
    if (!entry || entry.refs === 0) return;

    entry.refs--;
    if (entry.refs > 0) return;

    entry.releasedAt = now;
    entry.forced = false;
    if (entry.state === "pending") entry.state = "idle";
    if (entry.state === "idle") this.entries.delete(key);
  }

  public refs(key: string) {
    return this.entries.get(key)?.refs ?? 0;
  }

  /** Ask for an outfit to be loaded; held outfits only [acquire]. */
  public request(
    key: string,
    priority: number,
    { force = false }: { force?: boolean } = {},
  ) {
    const entry = this.entry(key);
    if (force && entry.refs > 0) entry.forced = true;

    if (entry.state === "loaded" || entry.state === "loading") return;

    if (entry.state === "pending") {
      entry.priority = Math.min(entry.priority, priority);
      return;
    }

    entry.state = "pending";
    entry.priority = priority;
    entry.order = this.requests++;
  }

  public setPriority(key: string, priority: number) {
    const entry = this.entries.get(key);
    if (entry?.state === "pending") entry.priority = priority;
  }

  public isLoaded(key: string) {
    return this.entries.get(key)?.state === "loaded";
  }

  public isPending(key: string) {
    const state = this.entries.get(key)?.state;
    return state === "pending" || state === "loading";
  }

  /**
   * The requests to start now; they are marked as loading. Requests that
   * `canStart` turns down (nowhere to load them yet) keep waiting.
   */
  public nextLoads(canStart: (key: string) => boolean = () => true): string[] {
    let inFlight = 0;
    let counted = 0;
    const waiting: [string, Entry][] = [];

    this.entries.forEach((entry, key) => {
      if (entry.state === "loading") inFlight++;
      if (this.countsTowardCap(entry)) counted++;
      if (entry.state === "pending" && entry.refs > 0) {
        waiting.push([key, entry]);
      }
    });

    waiting.sort(
      ([, a], [, b]) =>
        Number(b.forced) - Number(a.forced) ||
        a.priority - b.priority ||
        a.order - b.order,
    );

    const started: string[] = [];
    for (const [key, entry] of waiting) {
      if (inFlight >= this.options.concurrency) break;
      if (!entry.forced && counted >= this.options.cap) continue;
      if (!canStart(key)) continue;

      entry.state = "loading";
      inFlight++;
      if (!entry.forced) counted++;
      started.push(key);
    }

    return started;
  }

  public loaded(key: string, now: number) {
    const entry = this.entries.get(key);
    if (!entry) return;

    entry.state = "loaded";
    // Everyone left while it loaded: its grace starts now.
    if (entry.refs === 0) entry.releasedAt = now;
  }

  public failed(key: string) {
    const entry = this.entries.get(key);
    if (!entry) return;

    entry.state = "idle";
    if (entry.refs === 0) this.entries.delete(key);
  }

  /** Outfits to free now; they are forgotten here. */
  public collect(now: number): string[] {
    const unused: [string, Entry][] = [];
    let counted = 0;
    let waiting = 0;

    this.entries.forEach((entry, key) => {
      if (this.countsTowardCap(entry)) counted++;
      if (entry.state === "pending" && entry.refs > 0 && !entry.forced) {
        waiting++;
      }
      if (entry.state === "loaded" && entry.refs === 0) {
        unused.push([key, entry]);
      }
    });

    unused.sort(([, a], [, b]) => (a.releasedAt ?? 0) - (b.releasedAt ?? 0));

    let toMakeRoom = Math.max(0, waiting - (this.options.cap - counted));
    const freed: string[] = [];

    unused.forEach(([key, entry]) => {
      const expired = now - (entry.releasedAt ?? now) >= this.options.graceMs;
      if (!expired && toMakeRoom <= 0) return;
      // Every outfit freed here counted toward the cap
      toMakeRoom--;

      freed.push(key);
      this.entries.delete(key);
    });

    return freed;
  }

  private countsTowardCap(entry: Entry) {
    return (
      (entry.state === "loaded" || entry.state === "loading") && !entry.forced
    );
  }

  private entry(key: string) {
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { refs: 0, state: "idle", priority: 0, forced: false, order: 0 };
      this.entries.set(key, entry);
    }
    return entry;
  }
}

/**
 * The outfits to draw when the room has more than `cap`: those of the
 * nearest players. A loaded outfit counts as `stickiness` px nearer, so a
 * player on the edge doesn't flip between looks as people move.
 */
export function pickOutfits(
  players: { key: string; distance: number }[],
  {
    cap,
    isLoaded,
    stickiness,
  }: { cap: number; isLoaded: (key: string) => boolean; stickiness: number },
): Set<string> {
  const ranked = players
    .map(({ key, distance }) => ({
      key,
      rank: isLoaded(key) ? distance - stickiness : distance,
    }))
    .sort((a, b) => a.rank - b.rank);

  const allowed = new Set<string>();
  for (const { key } of ranked) {
    if (allowed.size >= cap) break;
    allowed.add(key);
  }

  return allowed;
}
