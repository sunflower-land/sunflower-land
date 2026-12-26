import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { loadPage } from "./lazyPage";

const isPending = async (promise: Promise<unknown>) => {
  const pending = Symbol("pending");
  const result = Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve(pending), 1)),
  ]);
  await vi.advanceTimersByTimeAsync(1);
  return (await result) === pending;
};

describe("loadPage", () => {
  const error = new TypeError("Failed to fetch dynamically imported module");
  const loads = async () => "page";
  const fails = () => Promise.reject(error);

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    location.hash = "#/marketplace";
  });
  afterEach(() => vi.useRealTimers());

  it("returns the page without reloading", async () => {
    const reload = vi.fn();

    await expect(loadPage("Marketplace", loads, reload)).resolves.toBe("page");
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads on a failed download, without showing the error meanwhile", async () => {
    const reload = vi.fn();

    expect(await isPending(loadPage("Marketplace", fails, reload))).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("throws instead of reloading again when the reload did not help", async () => {
    const reload = vi.fn();
    await isPending(loadPage("Marketplace", fails, reload));

    await expect(loadPage("Marketplace", fails, reload)).rejects.toBe(error);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("can reload again once the page has loaded", async () => {
    const reload = vi.fn();
    await isPending(loadPage("Marketplace", fails, reload));
    await loadPage("Marketplace", loads, reload);

    expect(await isPending(loadPage("Marketplace", fails, reload))).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  // World loads on every reload of /world/hall-of-fame, before the page in it.
  it("does not reload forever when a page inside a working page fails", async () => {
    const reload = vi.fn();
    await isPending(loadPage("HallOfFame", fails, reload));
    await loadPage("World", loads, reload);

    await expect(loadPage("HallOfFame", fails, reload)).rejects.toBe(error);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload a player who has moved to another page", async () => {
    const reload = vi.fn();
    let fail: (error: unknown) => void = () => undefined;
    const page = loadPage(
      "Marketplace",
      () => new Promise((_, reject) => (fail = reject)),
      reload,
    );
    location.hash = "#/";
    fail(error);

    await expect(page).rejects.toBe(error);
    expect(reload).not.toHaveBeenCalled();
  });

  it("throws if the player cancels the reload", async () => {
    const page = loadPage("Marketplace", fails, vi.fn());
    const result = expect(page).rejects.toBe(error);

    await vi.advanceTimersByTimeAsync(10_000);
    await result;
  });

  it("throws when session storage is blocked, as it could loop", async () => {
    const reload = vi.fn();
    const getItem = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });

    await expect(loadPage("Marketplace", fails, reload)).rejects.toBe(error);
    expect(reload).not.toHaveBeenCalled();
    getItem.mockRestore();
  });
});
