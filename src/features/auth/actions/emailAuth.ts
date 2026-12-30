import { CONFIG } from "lib/config";
import { fetchWithRetry } from "lib/fetchWithRetry";
import { randomID } from "lib/utils/random";

/** Mirrors the API's `domain/auth/password.ts`. */
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

/** What the API answers when it refuses an email signup or login. */
export const EMAIL_AUTH_ERRORS = [
  "EMAIL_INVALID",
  "PASSWORD_TOO_SHORT",
  "PASSWORD_TOO_LONG",
  "PASSWORD_TOO_COMMON",
  "EMAIL_IN_USE",
  "EMAIL_USES_GOOGLE",
  "EMAIL_LOGIN_FAILED",
  "EMAIL_TOO_MANY_ATTEMPTS",
] as const;

export type EmailAuthError = (typeof EMAIL_AUTH_ERRORS)[number] | "UNKNOWN";

export type EmailAuthResult =
  | { token: string; error?: undefined }
  | { token?: undefined; error: EmailAuthError };

/** Shape only: the address is a login name and is never verified. */
export const isEmailAddress = (email: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

/**
 * Creates an email + password account (`signup`) or logs in to one
 * (`signin`). Either way the answer is a session token that still has to go
 * through the auth machine's `verifying` step.
 */
export async function emailAuth({
  screen,
  email,
  password,
  signal,
}: {
  screen: "signup" | "signin";
  email: string;
  password: string;
  /** Aborted when the player leaves the form before the answer arrives. */
  signal?: AbortSignal;
}): Promise<EmailAuthResult> {
  const path = screen === "signup" ? "/email/signup" : "/email/login";

  let response: Response;
  try {
    response = await fetchWithRetry(
      `${CONFIG.API_URL}${path}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json;charset=UTF-8",
          "X-Transaction-ID": randomID(),
        },
        body: JSON.stringify({ email: email.trim(), password }),
        signal,
      },
      // Never replayed: a 429 here means "too many attempts", and a login
      // that is sent twice counts twice.
      { retries: 0, idempotent: false },
    );
  } catch {
    return { error: "UNKNOWN" };
  }

  let body: { token?: string; errorCode?: string } = {};
  try {
    body = await response.json();
  } catch {
    // Not JSON: handled as an unknown error below.
  }

  if (response.ok && body.token) return { token: body.token };

  const known = EMAIL_AUTH_ERRORS.find((code) => code === body.errorCode);

  return { error: known ?? "UNKNOWN" };
}
