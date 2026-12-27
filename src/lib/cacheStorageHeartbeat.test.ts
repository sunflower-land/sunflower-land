import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { startCacheStorageHeartbeat } from "./cacheStorageHeartbeat";

describe("startCacheStorageHeartbeat", () => {
  const url = "https://sunflower-land.com/game-assets/icons/disc.png";
  const cacheName = "protected-icons";

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("matches the cache entry immediately, then once per second, and keeps going", () => {
    const match = vi.fn().mockResolvedValue(undefined);

    startCacheStorageHeartbeat({ caches: { match }, cacheName, url });

    expect(match).toHaveBeenCalledTimes(1);
    expect(match).toHaveBeenCalledWith(url, { cacheName });

    vi.advanceTimersByTime(999);
    expect(match).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    expect(match).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(600_000);
    expect(match).toHaveBeenCalledTimes(602);
  });

  it("stops after the tick budget when one is given, counting the immediate lookup", () => {
    const match = vi.fn().mockResolvedValue(undefined);

    startCacheStorageHeartbeat({
      caches: { match },
      cacheName,
      url,
      ticks: 3,
      intervalMs: 500,
    });

    expect(match).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    expect(match).toHaveBeenCalledTimes(3);

    vi.advanceTimersByTime(60_000);
    expect(match).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("makes a single lookup and sets no timer for a budget of one", () => {
    const match = vi.fn().mockResolvedValue(undefined);

    startCacheStorageHeartbeat({ caches: { match }, cacheName, url, ticks: 1 });

    expect(match).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps ticking when a match rejects", async () => {
    const match = vi
      .fn()
      .mockRejectedValueOnce(new Error("storage unavailable"))
      .mockResolvedValue(undefined);

    startCacheStorageHeartbeat({ caches: { match }, cacheName, url });

    // Let the rejection settle; it must not surface as an unhandled rejection.
    await Promise.resolve();
    vi.advanceTimersByTime(1000);

    expect(match).toHaveBeenCalledTimes(2);
  });

  it("can be stopped", () => {
    const match = vi.fn().mockResolvedValue(undefined);

    const stop = startCacheStorageHeartbeat({
      caches: { match },
      cacheName,
      url,
    });

    vi.advanceTimersByTime(2000);
    expect(match).toHaveBeenCalledTimes(3);

    stop();
    vi.advanceTimersByTime(60_000);
    expect(match).toHaveBeenCalledTimes(3);
  });

  it("does nothing when CacheStorage is unavailable", () => {
    const stop = startCacheStorageHeartbeat({
      caches: undefined,
      cacheName,
      url,
    });

    expect(vi.getTimerCount()).toBe(0);
    expect(() => stop()).not.toThrow();
  });
});
