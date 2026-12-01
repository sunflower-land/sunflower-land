import type { Equipped } from "features/game/types/bumpkin";
import type { BuddyRequest, BuddySlots } from "features/game/types/buddies";
import type {
  GardenCompost,
  GardenPlantedToday,
  GardenPlots,
} from "features/game/types/communityGarden";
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

/** A garden as you see it: some fields are only for its owner. */
export type CommunityGardenData = {
  slots: BuddySlots;
  plots: GardenPlots;
  profiles: BuddyProfiles;
  plantedToday?: GardenPlantedToday;
  compost?: GardenCompost;
  balance?: {
    given: Record<number, number>;
    received: Record<number, number>;
  };
};

async function getData<T>(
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

export const getCommunityGarden = (token: string, ownerId: number) =>
  getData<CommunityGardenData>(token, {
    type: "communityGarden",
    ownerId: String(ownerId),
  });
