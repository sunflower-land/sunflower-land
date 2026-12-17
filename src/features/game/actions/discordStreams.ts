import { CONFIG } from "lib/config";
import { fetchWithRetry } from "lib/fetchWithRetry";

/** A scheduled event from the Sunflower Land Discord server. */
export type DiscordStream = {
  id: string;
  name: string;
  description: string;
  startAt: number;
  endAt: number;
  /** Discord reports the event as started. */
  isLive: boolean;
  kind: "discord" | "twitch" | "other";
  url: string;
};

const TEN_MINUTES = 10 * 60 * 1000;

/** undefined until the first load succeeds: callers fall back to the fixed schedule. */
let streams: DiscordStream[] | undefined;
let fetchedAt = 0;
let inFlight: Promise<void> | undefined;
const listeners = new Set<() => void>();

export const getDiscordStreams = () => streams;

export function subscribeDiscordStreams(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function fetchDiscordStreams(token: string): Promise<DiscordStream[]> {
  const url = new URL(`${CONFIG.API_URL}/data`);
  url.searchParams.set("type", "discordStreams");

  const res = await fetchWithRetry(url.toString(), {
    method: "GET",
    headers: {
      "content-type": "application/json;charset=UTF-8",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) throw new Error("Failed to fetch Discord streams");

  const response = (await res.json()) as {
    data?: { streams?: DiscordStream[] };
  };

  return response.data?.streams ?? [];
}

const HOUR_MS = 60 * 60 * 1000;

/** Art mode (no API): a sample schedule, so the Discord path can be previewed. */
const getStubDiscordStreams = (now: number): DiscordStream[] => [
  {
    id: "stub-dev-chat",
    name: "Dev Chat",
    description: "",
    startAt: now + HOUR_MS / 4,
    endAt: now + HOUR_MS / 4 + HOUR_MS,
    isLive: false,
    kind: "discord",
    url: "https://discord.gg/sunflowerland",
  },
  {
    id: "stub-twitch",
    name: "Twitch Stream",
    description: "",
    startAt: now + 2 * 24 * HOUR_MS,
    endAt: now + 2 * 24 * HOUR_MS + HOUR_MS,
    isLive: false,
    kind: "twitch",
    url: "https://www.twitch.tv/0xsunflowerstudios",
  },
];

/**
 * Loads the stream schedule from Discord's scheduled events, at most every
 * ten minutes. Safe to call often.
 */
export function loadDiscordStreams({
  token,
  now,
}: {
  token: string | undefined;
  now: number;
}): Promise<void> {
  if (!CONFIG.API_URL) {
    if (!streams) {
      streams = getStubDiscordStreams(now);
      listeners.forEach((listener) => listener());
    }
    return Promise.resolve();
  }
  if (!token) return Promise.resolve();
  if (inFlight) return inFlight;
  // Also spaces out retries after a failed load.
  if (now - fetchedAt < TEN_MINUTES) return Promise.resolve();

  inFlight = fetchDiscordStreams(token)
    .then((loaded) => {
      streams = loaded;
      fetchedAt = now;
      listeners.forEach((listener) => listener());
    })
    .catch((error) => {
      // Keep the last good schedule (or the fixed one) and try again later.
      fetchedAt = now;
      // eslint-disable-next-line no-console
      console.error("[streams] Could not load Discord streams", error);
    })
    .finally(() => {
      inFlight = undefined;
    });

  return inFlight;
}
