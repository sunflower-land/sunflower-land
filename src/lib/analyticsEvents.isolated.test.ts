import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from "vite-plus/test";
import { secureFetch } from "lib/requestToken";
import {
  alreadySent,
  markSent,
  parseSentLog,
  unmarkSent,
} from "./analyticsEvents";

const TODAY = "2026-12-21";
const TOMORROW = "2026-12-22";

describe("analyticsEvents dedupe", () => {
  it("sends a daily event once a day", () => {
    const event = { name: "gem_shop.viewed" as const };
    expect(alreadySent({}, event, TODAY)).toBe(false);

    const log = markSent({}, event, TODAY);
    expect(alreadySent(log, event, TODAY)).toBe(true);
    expect(alreadySent(log, event, TOMORROW)).toBe(false);
  });

  it("sends a once-only event once ever", () => {
    const event = { name: "world.first_visit" as const };
    const log = markSent({}, event, TODAY);
    expect(alreadySent(log, event, TOMORROW)).toBe(true);
  });

  it("sends one exposure per test", () => {
    const a = { name: "abtest.exposed" as const, test: "a" };
    const b = { name: "abtest.exposed" as const, test: "b" };
    const log = markSent({}, a, TODAY);
    expect(alreadySent(log, a, TOMORROW)).toBe(true);
    expect(alreadySent(log, b, TODAY)).toBe(false);
  });

  it("keeps one entry per event however many days pass", () => {
    const event = { name: "vip_upsell.viewed" as const };
    const log = markSent(markSent({}, event, TODAY), event, TOMORROW);
    expect(log).toEqual({ "vip_upsell.viewed": TOMORROW });
  });
});

vi.mock("lib/requestToken", () => ({
  secureFetch: vi.fn(async () => ({ ok: true, status: 200 })),
}));

vi.mock("lib/config", () => ({
  CONFIG: { API_URL: "https://api.test" },
}));

describe("stored log", () => {
  it("reads only a plain record of strings", () => {
    expect(parseSentLog('{"gem_shop.viewed":"2026-12-21"}')).toEqual({
      "gem_shop.viewed": "2026-12-21",
    });
    expect(parseSentLog(null)).toEqual({});
    expect(parseSentLog("null")).toEqual({});
    expect(parseSentLog("[1,2]")).toEqual({});
    expect(parseSentLog('"text"')).toEqual({});
    expect(parseSentLog("{not json")).toEqual({});
  });

  it("forgets events that were never stored, so they can be sent again", () => {
    const log = { "world.first_visit": TODAY, "gem_shop.viewed": TODAY };
    expect(
      unmarkSent(log, [{ event: { name: "world.first_visit" }, mark: TODAY }]),
    ).toEqual({ "gem_shop.viewed": TODAY });
  });

  it("keeps a newer mark that a later batch wrote for the same event", () => {
    // Yesterday's batch 404s after today's view was already marked.
    const log = { "gem_shop.viewed": TOMORROW };
    expect(
      unmarkSent(log, [{ event: { name: "gem_shop.viewed" }, mark: TODAY }]),
    ).toEqual({ "gem_shop.viewed": TOMORROW });
  });
});

describe("analyticsEvents client", () => {
  const secureFetchMock = secureFetch as Mock;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    secureFetchMock.mockClear();
  });

  afterEach(() => vi.useRealTimers());

  const freshClient = async () => {
    vi.resetModules();
    return (await import("./analyticsEvents")).analyticsEvents;
  };

  it("sends nothing before the session is known", async () => {
    const client = await freshClient();
    client.track("gem_shop.viewed");
    vi.runAllTimers();
    expect(secureFetchMock).not.toHaveBeenCalled();
  });

  it("batches events into one request with the session token", async () => {
    const client = await freshClient();
    client.initialise({ token: "jwt", farmId: 7 });
    client.track("gem_shop.viewed");
    client.track("world.first_visit");
    // A repeat inside the same day is dropped before it reaches the queue.
    client.track("gem_shop.viewed");
    vi.runAllTimers();

    expect(secureFetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = secureFetchMock.mock.calls[0];
    expect(url).toBe("https://api.test/analytics/events");
    expect(init.headers.Authorization).toBe("Bearer jwt");
    expect(JSON.parse(init.body)).toEqual({
      events: [{ name: "gem_shop.viewed" }, { name: "world.first_visit" }],
    });
  });

  it("never sends a farm's waiting events under another session", async () => {
    const client = await freshClient();
    client.initialise({ token: "jwt-a", farmId: 7 });
    client.track("gem_shop.viewed");
    // Farm B signs in before farm A's batch has gone out.
    client.initialise({ token: "jwt-b", farmId: 8 });
    client.track("world.first_visit");
    vi.runAllTimers();

    // Only farm B's event goes out, with farm B's token.
    expect(secureFetchMock).toHaveBeenCalledTimes(1);
    const [, init] = secureFetchMock.mock.calls[0];
    expect(init.headers.Authorization).toBe("Bearer jwt-b");
    expect(JSON.parse(init.body).events).toEqual([
      { name: "world.first_visit" },
    ]);

    // Farm A's dropped event is unmarked, so it goes out on its next session.
    client.initialise({ token: "jwt-a2", farmId: 7 });
    client.track("gem_shop.viewed");
    vi.runAllTimers();
    expect(secureFetchMock).toHaveBeenCalledTimes(2);
  });

  it("tries again later when the endpoint is not deployed yet", async () => {
    secureFetchMock.mockResolvedValueOnce({ ok: false, status: 404 });
    const client = await freshClient();
    client.initialise({ token: "jwt", farmId: 7 });
    client.track("world.first_visit");
    vi.runAllTimers();
    // Let the response settle.
    await Promise.resolve();
    await Promise.resolve();

    client.track("world.first_visit");
    vi.runAllTimers();
    expect(secureFetchMock).toHaveBeenCalledTimes(2);
  });

  it("sends nothing at or after sign-out", async () => {
    const client = await freshClient();
    client.initialise({ token: "jwt", farmId: 7 });
    client.track("gem_shop.viewed");
    client.reset();
    client.track("world.first_visit");
    vi.runAllTimers();
    expect(secureFetchMock).not.toHaveBeenCalled();
  });

  it("remembers what it sent across page loads", async () => {
    const first = await freshClient();
    first.initialise({ token: "jwt", farmId: 7 });
    first.track("world.first_visit");
    vi.runAllTimers();

    const second = await freshClient();
    second.initialise({ token: "jwt", farmId: 7 });
    second.track("world.first_visit");
    vi.runAllTimers();

    expect(secureFetchMock).toHaveBeenCalledTimes(1);
  });

  it("ignores an exposure to a test that is not configured", async () => {
    const client = await freshClient();
    client.initialise({ token: "jwt", farmId: 7 });
    client.exposeABTest("noSuchTest");
    vi.runAllTimers();
    expect(secureFetchMock).not.toHaveBeenCalled();
  });
});
