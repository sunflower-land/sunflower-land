import {
  alreadySent,
  markSent,
  parseSentLog,
  unmarkSent,
  type analyticsEvents,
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

jest.mock("lib/requestToken", () => ({
  secureFetch: jest.fn(async () => ({ ok: true, status: 200 })),
}));

jest.mock("lib/config", () => ({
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
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { secureFetch } = require("lib/requestToken") as {
    secureFetch: jest.Mock;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
    secureFetch.mockClear();
  });

  afterEach(() => jest.useRealTimers());

  const freshClient = () => {
    let client!: typeof analyticsEvents;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      client = require("./analyticsEvents").analyticsEvents;
    });
    return client;
  };

  it("sends nothing before the session is known", () => {
    const client = freshClient();
    client.track("gem_shop.viewed");
    jest.runAllTimers();
    expect(secureFetch).not.toHaveBeenCalled();
  });

  it("batches events into one request with the session token", () => {
    const client = freshClient();
    client.initialise({ token: "jwt", farmId: 7 });
    client.track("gem_shop.viewed");
    client.track("world.first_visit");
    // A repeat inside the same day is dropped before it reaches the queue.
    client.track("gem_shop.viewed");
    jest.runAllTimers();

    expect(secureFetch).toHaveBeenCalledTimes(1);
    const [url, init] = secureFetch.mock.calls[0];
    expect(url).toBe("https://api.test/analytics/events");
    expect(init.headers.Authorization).toBe("Bearer jwt");
    expect(JSON.parse(init.body)).toEqual({
      events: [{ name: "gem_shop.viewed" }, { name: "world.first_visit" }],
    });
  });

  it("sends a farm's queued events with its own token when the session changes", () => {
    const client = freshClient();
    client.initialise({ token: "jwt-a", farmId: 7 });
    client.track("gem_shop.viewed");
    // Farm B signs in before farm A's batch has gone out.
    client.initialise({ token: "jwt-b", farmId: 8 });
    client.track("world.first_visit");
    jest.runAllTimers();

    expect(secureFetch).toHaveBeenCalledTimes(2);
    const sent = secureFetch.mock.calls.map(([, init]) => ({
      token: init.headers.Authorization,
      events: JSON.parse(init.body).events,
    }));
    expect(sent).toEqual([
      { token: "Bearer jwt-a", events: [{ name: "gem_shop.viewed" }] },
      { token: "Bearer jwt-b", events: [{ name: "world.first_visit" }] },
    ]);
  });

  it("tries again later when the endpoint is not deployed yet", async () => {
    secureFetch.mockResolvedValueOnce({ ok: false, status: 404 });
    const client = freshClient();
    client.initialise({ token: "jwt", farmId: 7 });
    client.track("world.first_visit");
    jest.runAllTimers();
    // Let the response settle.
    await Promise.resolve();
    await Promise.resolve();

    client.track("world.first_visit");
    jest.runAllTimers();
    expect(secureFetch).toHaveBeenCalledTimes(2);
  });

  it("sends nothing after sign-out", () => {
    const client = freshClient();
    client.initialise({ token: "jwt", farmId: 7 });
    client.track("gem_shop.viewed");
    client.reset();
    // The waiting batch went out while the session was still valid...
    expect(secureFetch).toHaveBeenCalledTimes(1);

    // ...and nothing is queued or sent once it is gone.
    client.track("world.first_visit");
    jest.runAllTimers();
    expect(secureFetch).toHaveBeenCalledTimes(1);
  });

  it("remembers what it sent across page loads", () => {
    const first = freshClient();
    first.initialise({ token: "jwt", farmId: 7 });
    first.track("world.first_visit");
    jest.runAllTimers();

    const second = freshClient();
    second.initialise({ token: "jwt", farmId: 7 });
    second.track("world.first_visit");
    jest.runAllTimers();

    expect(secureFetch).toHaveBeenCalledTimes(1);
  });

  it("ignores an exposure to a test that is not configured", () => {
    const client = freshClient();
    client.initialise({ token: "jwt", farmId: 7 });
    client.exposeABTest("noSuchTest");
    jest.runAllTimers();
    expect(secureFetch).not.toHaveBeenCalled();
  });
});
