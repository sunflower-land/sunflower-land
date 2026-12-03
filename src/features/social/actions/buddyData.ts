import type { Equipped } from "features/game/types/bumpkin";
import type { BuddyRequest, BuddySlots } from "features/game/types/buddies";
import type { CommunityBin } from "features/game/types/communityBin";
import { ERRORS } from "lib/errors";
import { CONFIG } from "lib/config";
import { fetchWithRetry } from "lib/fetchWithRetry";

type BuddyProfiles = Record<number, { username: string; clothing?: Equipped }>;

/** Your own buddies and requests. */
export type BuddiesData = {
  slots: BuddySlots;
  requests: BuddyRequest[];
  profiles: BuddyProfiles;
};

/** A bin as you see it. Slot locks are only sent to its owner. */
export type CommunityBinData = {
  bin: CommunityBin;
  slots: BuddySlots;
  profiles: BuddyProfiles;
};

export async function getData<T>(
  token: string,
  params: Record<string, string>,
): Promise<T> {
  const url = new URL(`${CONFIG.API_URL}/data`);

  Object.entries(params).forEach(([key, value]) =>
    url.searchParams.set(key, value),
  );

  const response = await fetchWithRetry(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) throw new Error(ERRORS.FAILED_REQUEST);

  const { data } = await response.json();

  return data;
}

export const getBuddies = (token: string) =>
  getData<BuddiesData>(token, { type: "buddies" });

export const getCommunityBin = (token: string, ownerId: number) =>
  getData<CommunityBinData>(token, {
    type: "communityBin",
    ownerId: String(ownerId),
  });
