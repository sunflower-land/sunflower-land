import { CONFIG } from "lib/config";
import { secureFetch } from "lib/requestToken";
import { AB_TESTS } from "features/game/lib/abTests";

/**
 * First-party analytics: the few funnel steps only the client sees, sent to
 * the API's `POST /analytics/events` (stored as `player_milestones`).
 * Everything else (sessions, levels, purchases, ...) the API records itself.
 *
 * The API keeps each event at most once (or once a UTC day) and ignores
 * names it does not know, so this file only exists to avoid pointless
 * requests: it remembers what it already sent, in localStorage, and batches
 * the rest. Losing an event is acceptable; it never throws.
 */

/**
 * How often each event is kept. Mirrors `CLIENT_MILESTONES` in the API's
 * `domain/analytics/milestones.ts`.
 */
export const CLIENT_EVENTS = {
  "gem_shop.viewed": "daily",
  "vip_upsell.viewed": "daily",
  "premium_upsell.viewed": "daily",
  "world.first_visit": "once",
} as const;

export type ClientEventName = keyof typeof CLIENT_EVENTS;

type QueuedEvent = { name: ClientEventName | "abtest.exposed"; test?: string };

/** What was already sent for a farm: event id -> UTC day, or "once". */
export type SentLog = Record<string, string>;

const eventId = (event: QueuedEvent) =>
  event.test ? `${event.name}:${event.test}` : event.name;

/** Pure: whether this event was already sent and needs no request. */
export function alreadySent(
  sent: SentLog,
  event: QueuedEvent,
  today: string,
): boolean {
  const last = sent[eventId(event)];
  if (!last) return false;
  if (event.name === "abtest.exposed") return true;
  return CLIENT_EVENTS[event.name] === "once" || last === today;
}

/** Pure: the log after sending `event`. Daily entries are overwritten, so it never grows past one entry per event. */
export function markSent(
  sent: SentLog,
  event: QueuedEvent,
  today: string,
): SentLog {
  return { ...sent, [eventId(event)]: today };
}

/** An event waiting to be sent, with the mark it wrote in the log. */
type Pending = { event: QueuedEvent; mark: string };

/**
 * Pure: the log without these events, so they can be sent again. A mark a
 * later batch has written since (the same view on the next day) is kept.
 */
export function unmarkSent(sent: SentLog, pending: Pending[]): SentLog {
  const next = { ...sent };
  for (const { event, mark } of pending) {
    if (next[eventId(event)] === mark) delete next[eventId(event)];
  }
  return next;
}

/**
 * Pure: a stored log, or an empty one when it is missing or not a record of
 * strings. Bad storage must never stop a modal from opening.
 */
export function parseSentLog(raw: string | null): SentLog {
  try {
    const value: unknown = JSON.parse(raw ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(([, v]) => typeof v === "string"),
    ) as SentLog;
  } catch {
    return {};
  }
}

const MAX_BATCH = 10;
const FLUSH_DELAY_MS = 2000;

const storageKey = (farmId: number) => `sl.analyticsEvents.${farmId}`;

const readLog = (farmId: number): SentLog => {
  try {
    return parseSentLog(localStorage.getItem(storageKey(farmId)));
  } catch {
    return {};
  }
};

const writeLog = (farmId: number, log: SentLog) => {
  try {
    localStorage.setItem(storageKey(farmId), JSON.stringify(log));
  } catch {
    // Private mode or full storage: the API still drops the duplicate.
  }
};

class AnalyticsEvents {
  private token?: string;
  private farmId?: number;
  private queue: Pending[] = [];
  private timer?: ReturnType<typeof setTimeout>;

  /** Called once the session is known (game machine `initialiseAnalytics`). */
  public initialise({ token, farmId }: { token?: string; farmId: number }) {
    // Nothing is sent across a session change: a request from the previous
    // session still in flight could leave the request-signing layer holding
    // that session's code. Its waiting events are dropped and unmarked, so
    // that farm sends them again next time it plays.
    if (farmId !== this.farmId || token !== this.token) this.discardPending();
    this.token = token;
    this.farmId = farmId;
  }

  /** Sign-out: drop what is waiting (see `initialise`) and forget the session. */
  public reset() {
    this.discardPending();
    this.token = undefined;
    this.farmId = undefined;
  }

  public track(name: ClientEventName) {
    this.enqueue({ name });
  }

  /**
   * Record that the player reached the feature an A/B test changes. Call it
   * where that feature first shows. The API looks up the variant itself.
   */
  public exposeABTest(test: string) {
    if (!AB_TESTS[test]) return;
    this.enqueue({ name: "abtest.exposed", test });
  }

  private enqueue(event: QueuedEvent) {
    if (!CONFIG.API_URL || !this.token || !this.farmId) return;

    const today = new Date().toISOString().slice(0, 10);
    const log = readLog(this.farmId);
    if (alreadySent(log, event, today)) return;

    // Marked before sending: a failed request should drop the event, not
    // send it again on every modal open.
    writeLog(this.farmId, markSent(log, event, today));
    this.queue.push({ event, mark: today });

    if (this.queue.length >= MAX_BATCH) {
      this.flush();
    } else if (!this.timer) {
      this.timer = setTimeout(() => this.flush(), FLUSH_DELAY_MS);
    }
  }

  private discardPending() {
    clearTimeout(this.timer);
    this.timer = undefined;
    const pending = this.queue.splice(0);
    if (pending.length && this.farmId) {
      writeLog(this.farmId, unmarkSent(readLog(this.farmId), pending));
    }
  }

  private flush() {
    clearTimeout(this.timer);
    this.timer = undefined;
    const batch = this.queue.splice(0, MAX_BATCH);
    const farmId = this.farmId;
    if (!batch.length || !this.token || !farmId) return;

    secureFetch(`${CONFIG.API_URL}/analytics/events`, {
      method: "POST",
      headers: {
        "content-type": "application/json;charset=UTF-8",
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({ events: batch.map((p) => p.event) }),
    })
      .then((response) => {
        // No endpoint (an API that has not shipped it yet): nothing was
        // stored, so let these events be sent again later. Any other failure
        // drops them, as planned.
        if (response.status === 404) {
          writeLog(farmId, unmarkSent(readLog(farmId), batch));
        }
      })
      .catch(() => undefined);

    if (this.queue.length) {
      this.timer = setTimeout(() => this.flush(), FLUSH_DELAY_MS);
    }
  }
}

export const analyticsEvents = new AnalyticsEvents();
