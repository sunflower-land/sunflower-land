import { CONFIG } from "lib/config";
import { fetchWithRetry } from "lib/fetchWithRetry";
import { ERRORS } from "lib/errors";
import type { OfficialTweet } from "../types/social";

/**
 * Loads our latest X posts that players can boost for a reward, from `/data`.
 */
export async function getOfficialTweets({
  token,
}: {
  token: string;
}): Promise<OfficialTweet[]> {
  const url = new URL(`${CONFIG.API_URL}/data`);
  url.searchParams.set("type", "officialTweets");

  const response = await fetchWithRetry(url, {
    method: "GET",
    headers: {
      "content-type": "application/json;charset=UTF-8",
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status === 429) {
    throw new Error(ERRORS.TOO_MANY_REQUESTS);
  }

  if (!response.ok) {
    throw new Error(ERRORS.FAILED_REQUEST);
  }

  const { data } = await response.json();

  return (Array.isArray(data?.tweets) ? data.tweets : []) as OfficialTweet[];
}
