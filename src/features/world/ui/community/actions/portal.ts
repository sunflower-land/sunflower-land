import jwt_decode from "jwt-decode";
import type { Token } from "features/auth/actions/login";
import { CONFIG } from "lib/config";
import { fetchWithRetry } from "lib/fetchWithRetry";
import { ERRORS } from "lib/errors";
import { storagePathname } from "lib/phaserPreview";
import { apiError, createApiError } from "lib/apiError";

type Request = {
  portalId: string;
  token: string;
  farmId: number;
  /** When true, skip localStorage cache and always POST `/portal/:id/login`. */
  skipCache?: boolean;
};

const API_URL = CONFIG.API_URL;

export async function portal(request: Request) {
  if (!request.skipCache) {
    const cachedToken = getMinigameToken(request.portalId);

    if (cachedToken) {
      const token = decodeToken(cachedToken);
      const isFresh = token.exp * 1000 > Date.now() + TOKEN_BUFFER_MS;
      const isValid = !!token.userAccess;

      if (isFresh && isValid) {
        return { token: cachedToken };
      }
    }
  }

  // Uses same autosave event driven endpoint
  const response = await fetchWithRetry(
    `${API_URL}/portal/${request.portalId}/login`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json;charset=UTF-8",
        Authorization: `Bearer ${request.token}`,
      },
      body: JSON.stringify({
        farmId: request.farmId,
      }),
    },
  );

  if (response.status >= 400) {
    const endpoint = `POST /portal/${request.portalId}/login`;

    if (await isMaintenanceResponse(response)) {
      throw createApiError({
        code: ERRORS.MAINTENANCE,
        status: response.status,
        endpoint,
      });
    }

    throw await apiError(response, {
      endpoint,
      fallbackCode: ERRORS.PORTAL_LOGIN_ERROR,
    });
  }

  const data: { token: string } = await response.json();

  saveJWT({ token: data.token, name: request.portalId });

  return data;
}

/** `fetchWithRetry` hands a maintenance 503 straight back instead of retrying it. */
const isMaintenanceResponse = async (response: Response): Promise<boolean> => {
  if (response.status !== 503) return false;

  const data = await response
    .clone()
    .json()
    .catch(() => undefined);

  return data?.message === "Temporary maintenance";
};

const host = window.location.host.replace(/^www\./, "");
// v2: portal tokens cached by earlier releases are no longer accepted by the
// API. A new key drops them all, so every portal logs in again once.
const LOCAL_STORAGE_KEY = `sb_wiz.zpc.minigame.v2.${host}-${storagePathname}`;

type MinigameSessions = Partial<Record<string, string>>;

function getMinigameToken(name: string): string | null {
  const item = localStorage.getItem(LOCAL_STORAGE_KEY);

  if (!item) {
    return null;
  }

  const sessions = JSON.parse(item) as MinigameSessions;

  return sessions[name] as string;
}

export function decodeToken(token: string): Token {
  let decoded = jwt_decode(token) as any;

  decoded = {
    ...decoded,
    // SSO token puts fields in the properties so we need to elevate them
    ...decoded.properties,
  };

  return decoded;
}

/**
 * Reduce 1 hours as a buffer for a user session
 * This will mitigate people in the middle of their session becoming unauthorised
 */
const TOKEN_BUFFER_MS = 1000 * 60 * 60 * 1;

export function saveJWT({ token, name }: { token: string; name: string }) {
  let sessions: MinigameSessions = {};
  const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (stored) {
    try {
      sessions = JSON.parse(stored);
    } catch {
      sessions = {};
    }
  }

  sessions[name] = token;

  return localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sessions));
}

export function removeMinigameJWTs() {
  localStorage.removeItem(LOCAL_STORAGE_KEY);
}
