/** Automatic attempts before the player is asked to retry by hand. */
export const MAX_RECONNECT_ATTEMPTS = 6;

/** A connection held this long counts as healthy, so attempts start over. */
export const STABLE_CONNECTION_MS = 30_000;

const MIN_DELAY_MS = 1_000;
const FIRST_SPREAD_MS = 5_000;
const MAX_SPREAD_MS = 30_000;

/**
 * Close codes where reconnecting by itself would be wrong:
 * - 1005: the server replaced this session with a newer one for the same farm
 *   (another tab). Two tabs would keep taking the connection off each other.
 * - 4002: the room closed the connection because of an error.
 */
const STAY_DISCONNECTED_CODES = [1005, 4002];

export const shouldReconnect = (code: number) =>
  !STAY_DISCONNECTED_CODES.includes(code);

/**
 * How long to wait before an attempt (the first is 1). Random, because a server
 * restart drops everyone at once and they shouldn't all rejoin together.
 */
export const reconnectDelayMs = (
  attempt: number,
  random: () => number = Math.random,
) => {
  const spread = Math.min(FIRST_SPREAD_MS * 2 ** (attempt - 1), MAX_SPREAD_MS);
  return MIN_DELAY_MS + random() * spread;
};
