import { CONFIG } from "lib/config";
import { getFirstTouch } from "./attribution";

/**
 * The steps a visitor takes before they have a farm, sent to the API's
 * `POST /visits` so we can see where signups are lost. The visitor is a
 * random id in a cookie, sent along at signup to join the visit to the farm.
 * Existing players are not tracked. Losing a step is fine; this never throws.
 *
 * The landing page sends its own steps with the same cookies (`visits.js` in
 * the sunflowers-landing-page repo): change the cookies in both.
 */
export const VISITOR_COOKIE = "sl_visitor";
/** Set once this browser has had a farm. */
export const PLAYER_COOKIE = "sl_player";

/** Mirrors `CLIENT_VISITOR_STEPS` in the API, minus the landing page's own. */
export type VisitStep =
  | "game_opened"
  | "login_opened"
  | "method_chosen"
  | "authenticated";

export type LoginMethod = "email" | "google" | "wallet";

/** 400 days, the longest a browser keeps a cookie. */
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;
const ROOT_DOMAIN = "sunflower-land.com";

const VISITOR_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Pure: the cookie to write. `www.` and the bare domain both serve the site
 * without redirecting, and localStorage is not shared between them, so the
 * cookie sits on the parent domain.
 */
export function visitorCookie(
  name: string,
  value: string,
  { hostname, protocol }: Pick<Location, "hostname" | "protocol">,
): string {
  const shared =
    hostname === ROOT_DOMAIN || hostname.endsWith(`.${ROOT_DOMAIN}`);
  return [
    `${name}=${value}`,
    "Path=/",
    `Max-Age=${MAX_AGE_SECONDS}`,
    "SameSite=Lax",
    ...(shared ? [`Domain=${ROOT_DOMAIN}`] : []),
    ...(protocol === "https:" ? ["Secure"] : []),
  ].join("; ");
}

const readCookie = (name: string): string | undefined =>
  document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1);

const writeCookie = (name: string, value: string) => {
  document.cookie = visitorCookie(name, value, window.location);
};

/** `crypto.randomUUID` is missing on older Safari and plain-http pages. */
function newVisitorId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

const isPlayer = () => readCookie(PLAYER_COOKIE) === "1";

/** The visitor signing up, if this browser has one and no farm yet. */
export function getVisitorId(): string | undefined {
  try {
    const id = readCookie(VISITOR_COOKIE);
    return id && VISITOR_ID.test(id) && !isPlayer() ? id : undefined;
  } catch {
    return undefined;
  }
}

/** Steps already sent on this page load. The API keeps the first time only. */
const sent = new Set<string>();

function send(visitorId: string, step: string, method?: LoginMethod) {
  const key = `${step}:${method ?? ""}`;
  if (!CONFIG.API_URL || sent.has(key)) return;
  sent.add(key);

  const touch = getFirstTouch();
  // A beacon survives the page leaving for Google. A string body goes as
  // text/plain, which needs no CORS preflight.
  navigator.sendBeacon(
    `${CONFIG.API_URL}/visits`,
    JSON.stringify({
      visitorId,
      step,
      method,
      touch: touch && {
        utm_source: touch.utm_source,
        utm_medium: touch.utm_medium,
        utm_campaign: touch.utm_campaign,
        fbclid: touch.fbclid,
        referrer: touch.referrer,
      },
    }),
  );
}

/** Records that a visitor without a farm reached `step`. */
export function trackVisit(step: VisitStep, method?: LoginMethod): void {
  try {
    if (!CONFIG.API_URL || isPlayer()) return;
    let visitorId = getVisitorId();
    if (!visitorId) {
      visitorId = newVisitorId();
      writeCookie(VISITOR_COOKIE, visitorId);
      // The browser refused the cookie: each step would be a new visitor.
      if (getVisitorId() !== visitorId) return;
    }
    send(visitorId, step, method);
  } catch {
    // Cookies or beacons are blocked.
  }
}

/** The visitor just created a farm. The API recorded it with the signup. */
export function markSignedUp(): void {
  try {
    writeCookie(PLAYER_COOKIE, "1");
  } catch {
    // Cookies are blocked.
  }
}

/**
 * The browser has a farm that was not created just now. If we had taken it
 * for a new visitor, the API is told so the funnel leaves it out.
 */
export function markSignedIn(): void {
  try {
    if (isPlayer()) return;
    const visitorId = getVisitorId();
    // First, so a failed send doesn't leave an existing player tracked.
    markSignedUp();
    if (visitorId) send(visitorId, "signed_in");
  } catch {
    // Cookies or beacons are blocked.
  }
}
