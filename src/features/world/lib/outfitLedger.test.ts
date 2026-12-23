import { describe, expect, it } from "vite-plus/test";
import { OutfitLedger, pickOutfits } from "./outfitLedger";

const ledger = (
  overrides: Partial<ConstructorParameters<typeof OutfitLedger>[0]> = {},
) => new OutfitLedger({ graceMs: 1000, cap: 3, concurrency: 2, ...overrides });

describe("OutfitLedger loading", () => {
  it("starts the nearest requests first, at most `concurrency` at a time", () => {
    const outfits = ledger();
    ["far", "near", "middle"].forEach((key) => outfits.acquire(key));
    outfits.request("far", 300);
    outfits.request("near", 10);
    outfits.request("middle", 100);

    expect(outfits.nextLoads()).toEqual(["near", "middle"]);
    // Both slots are busy
    expect(outfits.nextLoads()).toEqual([]);

    outfits.loaded("near", 0);
    expect(outfits.nextLoads()).toEqual(["far"]);
  });

  it("re-orders waiting requests when their priority changes", () => {
    const outfits = ledger({ concurrency: 1 });
    ["a", "b"].forEach((key) => outfits.acquire(key));
    outfits.request("a", 10);
    outfits.request("b", 20);
    outfits.setPriority("b", 5);

    expect(outfits.nextLoads()).toEqual(["b"]);
  });

  it("keeps the lowest priority when a key is requested twice", () => {
    const outfits = ledger({ concurrency: 1 });
    ["a", "b"].forEach((key) => outfits.acquire(key));
    outfits.request("a", 10);
    outfits.request("b", 20);
    outfits.request("b", 5);
    // The last request is the farthest: "b" still goes before "a"
    outfits.request("b", 50);

    expect(outfits.nextLoads()).toEqual(["b"]);
  });

  it("keeps a request waiting while it cannot start yet, and starts it later", () => {
    const outfits = ledger({ concurrency: 1 });
    ["a", "b"].forEach((key) => outfits.acquire(key));
    outfits.request("a", 1);
    outfits.request("b", 2);

    // "a" has nowhere to load yet: "b" takes the slot, "a" keeps waiting
    expect(outfits.nextLoads((key) => key !== "a")).toEqual(["b"]);
    expect(outfits.isPending("a")).toBe(true);

    outfits.loaded("b", 0);
    expect(outfits.nextLoads()).toEqual(["a"]);
  });

  it("never starts a request nobody holds any more", () => {
    const outfits = ledger();
    outfits.acquire("gone");
    outfits.request("gone", 1);
    outfits.release("gone", 0);

    expect(outfits.nextLoads()).toEqual([]);
  });

  it("does not request what is loaded or already loading", () => {
    const outfits = ledger();
    outfits.acquire("a");
    outfits.request("a", 1);
    expect(outfits.nextLoads()).toEqual(["a"]);

    outfits.request("a", 1);
    expect(outfits.nextLoads()).toEqual([]);

    outfits.loaded("a", 0);
    outfits.request("a", 1);
    expect(outfits.nextLoads()).toEqual([]);
    expect(outfits.isLoaded("a")).toBe(true);
  });

  it("can ask again after a failed load", () => {
    const outfits = ledger();
    outfits.acquire("a");
    outfits.request("a", 1);
    expect(outfits.nextLoads()).toEqual(["a"]);

    outfits.failed("a");
    expect(outfits.isLoaded("a")).toBe(false);
    outfits.request("a", 1);
    expect(outfits.nextLoads()).toEqual(["a"]);
  });

  it("stops starting loads at the cap; forced outfits don't count", () => {
    const outfits = ledger({ cap: 2, concurrency: 5 });
    ["a", "b", "c", "npc"].forEach((key) => outfits.acquire(key));
    outfits.request("a", 1);
    outfits.request("b", 2);
    outfits.request("c", 3);
    outfits.request("npc", 4, { force: true });

    expect(outfits.nextLoads()).toEqual(["npc", "a", "b"]);
  });

  it("a forced request jumps the queue", () => {
    const outfits = ledger({ concurrency: 1 });
    ["a", "me"].forEach((key) => outfits.acquire(key));
    outfits.request("a", 1);
    outfits.request("me", 500, { force: true });

    expect(outfits.nextLoads()).toEqual(["me"]);
  });
});

describe("OutfitLedger release", () => {
  it("frees an outfit once nobody has used it for the grace period", () => {
    const outfits = ledger({ graceMs: 1000 });
    outfits.acquire("a");
    outfits.acquire("a");
    outfits.request("a", 1);
    outfits.nextLoads();
    outfits.loaded("a", 0);

    outfits.release("a", 100);
    expect(outfits.collect(5000)).toEqual([]);

    outfits.release("a", 200);
    expect(outfits.collect(1199)).toEqual([]);
    expect(outfits.collect(1200)).toEqual(["a"]);
    expect(outfits.isLoaded("a")).toBe(false);
    // Only once
    expect(outfits.collect(9000)).toEqual([]);
  });

  it("keeps an outfit that is picked up again within the grace period", () => {
    const outfits = ledger({ graceMs: 1000 });
    outfits.acquire("a");
    outfits.request("a", 1);
    outfits.nextLoads();
    outfits.loaded("a", 0);

    outfits.release("a", 100);
    outfits.acquire("a");

    expect(outfits.collect(5000)).toEqual([]);
    expect(outfits.refs("a")).toBe(1);
  });

  it("frees unused outfits early to make room for waiting ones, least recently released first", () => {
    const outfits = ledger({ cap: 2, concurrency: 5, graceMs: 60_000 });
    ["old", "recent"].forEach((key) => {
      outfits.acquire(key);
      outfits.request(key, 1);
    });
    outfits.nextLoads();
    outfits.loaded("old", 0);
    outfits.loaded("recent", 0);
    outfits.release("old", 10);
    outfits.release("recent", 20);

    // Nothing waits: both stay for their grace period
    expect(outfits.collect(30)).toEqual([]);

    outfits.acquire("wanted");
    outfits.request("wanted", 1);
    expect(outfits.nextLoads()).toEqual([]);

    // One is waiting at the cap: the oldest unused outfit goes now
    expect(outfits.collect(40)).toEqual(["old"]);
    expect(outfits.nextLoads()).toEqual(["wanted"]);
    expect(outfits.collect(50)).toEqual([]);
  });

  it("counts an expired outfit toward the room it makes", () => {
    const outfits = ledger({ cap: 2, concurrency: 5, graceMs: 1000 });
    ["expired", "recent"].forEach((key) => {
      outfits.acquire(key);
      outfits.request(key, 1);
    });
    outfits.nextLoads();
    outfits.loaded("expired", 0);
    outfits.loaded("recent", 0);
    outfits.release("expired", 0);
    outfits.release("recent", 1500);

    outfits.acquire("wanted");
    outfits.request("wanted", 1);

    // One waits at the cap; freeing the expired outfit makes that room, so
    // the outfit still in its grace period stays
    expect(outfits.collect(2000)).toEqual(["expired"]);
    expect(outfits.isLoaded("recent")).toBe(true);
  });

  it("never frees an outfit in use, even when others wait", () => {
    const outfits = ledger({ cap: 1, concurrency: 5 });
    ["a", "b"].forEach((key) => {
      outfits.acquire(key);
      outfits.request(key, 1);
    });
    outfits.nextLoads();
    outfits.loaded("a", 0);

    expect(outfits.collect(99_999)).toEqual([]);
    expect(outfits.nextLoads()).toEqual([]);
  });

  it("an outfit no longer in use stops counting as forced", () => {
    const outfits = ledger({ cap: 1, concurrency: 5, graceMs: 60_000 });
    outfits.acquire("npc");
    outfits.request("npc", 1, { force: true });
    outfits.nextLoads();
    outfits.loaded("npc", 0);
    outfits.release("npc", 10);

    outfits.acquire("a");
    outfits.request("a", 1);
    outfits.acquire("b");
    outfits.request("b", 2);
    // "npc" now counts toward the cap like any unused outfit: it goes to
    // make room, and then one waiting outfit fits
    expect(outfits.nextLoads()).toEqual([]);
    expect(outfits.collect(20)).toEqual(["npc"]);
    expect(outfits.nextLoads()).toEqual(["a"]);
  });

  it("ignores a release without an acquire", () => {
    const outfits = ledger();
    outfits.release("never", 0);
    expect(outfits.refs("never")).toBe(0);
    expect(outfits.collect(99_999)).toEqual([]);
  });
});

describe("pickOutfits", () => {
  const isLoaded = (loaded: string[]) => (key: string) => loaded.includes(key);

  it("allows the outfits of the nearest players, up to the cap", () => {
    const allowed = pickOutfits(
      [
        { key: "far", distance: 300 },
        { key: "near", distance: 10 },
        { key: "middle", distance: 100 },
      ],
      { cap: 2, isLoaded: isLoaded([]), stickiness: 0 },
    );

    expect([...allowed].sort()).toEqual(["middle", "near"]);
  });

  it("counts an outfit worn by several players once", () => {
    const allowed = pickOutfits(
      [
        { key: "a", distance: 1 },
        { key: "a", distance: 2 },
        { key: "b", distance: 3 },
      ],
      { cap: 2, isLoaded: isLoaded([]), stickiness: 0 },
    );

    expect([...allowed].sort()).toEqual(["a", "b"]);
  });

  it("keeps a loaded outfit over a slightly nearer unloaded one", () => {
    const players = [
      { key: "loaded", distance: 120 },
      { key: "new", distance: 100 },
    ];

    expect([
      ...pickOutfits(players, {
        cap: 1,
        isLoaded: isLoaded(["loaded"]),
        stickiness: 48,
      }),
    ]).toEqual(["loaded"]);

    // ... but not over a much nearer one
    expect([
      ...pickOutfits([{ key: "loaded", distance: 200 }, players[1]], {
        cap: 1,
        isLoaded: isLoaded(["loaded"]),
        stickiness: 48,
      }),
    ]).toEqual(["new"]);
  });
});
