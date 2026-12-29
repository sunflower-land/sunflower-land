import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("lib/config", () => ({ CONFIG: { API_URL: "https://api.test" } }));

const beacon = vi.fn<(url: string, body: string) => boolean>(() => true);

const load = async () => {
  vi.resetModules();
  return import("./visitor");
};

const bodies = () => beacon.mock.calls.map(([, body]) => JSON.parse(body));

describe("visitor", () => {
  beforeEach(() => {
    for (const name of ["sl_visitor", "sl_player"]) {
      document.cookie = `${name}=; Path=/; Max-Age=0`;
    }
    beacon.mockClear();
    Object.defineProperty(navigator, "sendBeacon", {
      value: beacon,
      configurable: true,
    });
  });

  it("shares the cookie between www and the bare domain", async () => {
    const { visitorCookie } = await load();
    for (const hostname of ["sunflower-land.com", "www.sunflower-land.com"]) {
      expect(
        visitorCookie("a", "1", { hostname, protocol: "https:" }),
      ).toContain("Domain=sunflower-land.com; Secure");
    }
    expect(
      visitorCookie("a", "1", { hostname: "localhost", protocol: "http:" }),
    ).not.toMatch(/Domain|Secure/);
    expect(
      visitorCookie("a", "1", {
        hostname: "notsunflower-land.com",
        protocol: "https:",
      }),
    ).not.toContain("Domain");
  });

  it("sends each step once, under one id that survives a reload", async () => {
    const first = await load();
    first.trackVisit("game_opened");
    first.trackVisit("game_opened");
    first.trackVisit("login_opened");

    const second = await load();
    second.trackVisit("authenticated");

    expect(beacon.mock.calls[0][0]).toBe("https://api.test/visits");
    expect(bodies().map((b) => b.step)).toEqual([
      "game_opened",
      "login_opened",
      "authenticated",
    ]);
    expect(new Set(bodies().map((b) => b.visitorId)).size).toBe(1);
    expect(second.getVisitorId()).toBe(bodies()[0].visitorId);
  });

  it("keeps an id the landing page set", async () => {
    const id = "3f1c2b7e-5d4a-4c1e-9b7a-2f6d8e0a1b2c";
    document.cookie = `sl_visitor=${id}; Path=/`;
    (await load()).trackVisit("game_opened");
    expect(bodies()[0].visitorId).toBe(id);
  });

  it("stops tracking once the visitor has a farm", async () => {
    const visitor = await load();
    visitor.trackVisit("game_opened");
    visitor.markSignedUp();
    visitor.trackVisit("login_opened");
    visitor.markSignedIn();
    expect(bodies().map((b) => b.step)).toEqual(["game_opened"]);
    expect(visitor.getVisitorId()).toBeUndefined();
  });

  it("reports an existing player who signed back in, once", async () => {
    const visitor = await load();
    visitor.trackVisit("game_opened");
    visitor.markSignedIn();
    visitor.markSignedIn();
    expect(bodies().map((b) => b.step)).toEqual(["game_opened", "signed_in"]);
  });

  it("sends nothing for a player we never saw as a visitor", async () => {
    (await load()).markSignedIn();
    expect(beacon).not.toHaveBeenCalled();
  });

  it("sends nothing when the browser refuses the cookie", async () => {
    const visitor = await load();
    const write = vi
      .spyOn(document, "cookie", "set")
      .mockImplementation(() => undefined);
    visitor.trackVisit("game_opened");
    visitor.trackVisit("login_opened");
    write.mockRestore();
    expect(beacon).not.toHaveBeenCalled();
  });

  it("stops tracking an existing player even if the send fails", async () => {
    const visitor = await load();
    visitor.trackVisit("game_opened");
    beacon.mockImplementationOnce(() => {
      throw new Error("blocked");
    });
    visitor.markSignedIn();
    expect(document.cookie).toContain("sl_player=1");
  });
});
