import type { Equipped } from "features/game/types/bumpkin";
import type { Gift } from "features/game/types/playerGifts";
import { getData } from "./buddyData";

export type GiftProfile = { username: string; clothing?: Equipped };

/** Your gifts: the ones waiting for you, and who you can send today's to. */
export type GiftsData = {
  /** Gifts waiting to be claimed, oldest first */
  received: Gift[];
  /** The gift you sent today, if you have */
  sentToday?: Gift;
  /** Who you can send a gift to */
  mutuals: number[];
  profiles: Record<number, GiftProfile>;
};

export const getGifts = (token: string) =>
  getData<GiftsData>(token, { type: "gifts" });
