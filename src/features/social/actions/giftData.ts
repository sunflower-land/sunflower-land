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
  /** When you last sent each player a gift, by farm id */
  lastGiftedAt: Record<number, number>;
};

export const getGifts = (token: string) =>
  getData<GiftsData>(token, { type: "gifts" });

/** Your mutual followers, all of them rather than the ones `getGifts` lists, matching a search. */
export type GiftSearchData = {
  /** Newest follows first */
  matches: number[];
  profiles: Record<number, GiftProfile>;
};

export const searchGifts = (token: string, search: string) =>
  getData<GiftSearchData>(token, { type: "giftSearch", search });
