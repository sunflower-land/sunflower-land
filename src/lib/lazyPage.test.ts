import { loadPage } from "./lazyPage";

const isPending = async (promise: Promise<unknown>) => {
  const pending = Symbol("pending");
  const tick = new Promise((resolve) => setTimeout(() => resolve(pending)));
  return (await Promise.race([promise, tick])) === pending;
};

describe("loadPage", () => {
  const error = new TypeError("Failed to fetch dynamically imported module");
  const fails = () => Promise.reject(error);

  beforeEach(() => sessionStorage.clear());

  it("returns the page without reloading", async () => {
    const reload = jest.fn();

    await expect(loadPage(async () => "page", reload)).resolves.toBe("page");
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads on a failed download and never settles, so no error shows", async () => {
    const reload = jest.fn();

    expect(await isPending(loadPage(fails, reload))).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("throws instead of reloading again when the reload did not help", async () => {
    const reload = jest.fn();
    void loadPage(fails, reload);
    await new Promise((resolve) => setTimeout(resolve));

    await expect(loadPage(fails, reload)).rejects.toBe(error);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("can reload again once a page has loaded", async () => {
    const reload = jest.fn();
    void loadPage(fails, reload);
    await new Promise((resolve) => setTimeout(resolve));
    await loadPage(async () => "page", reload);

    expect(await isPending(loadPage(fails, reload))).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("throws when session storage is blocked, as it could loop", async () => {
    const reload = jest.fn();
    const getItem = jest
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });

    await expect(loadPage(fails, reload)).rejects.toBe(error);
    expect(reload).not.toHaveBeenCalled();
    getItem.mockRestore();
  });
});
