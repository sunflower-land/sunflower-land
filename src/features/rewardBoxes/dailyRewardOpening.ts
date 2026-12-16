import { useSyncExternalStore } from "react";
import type { InventoryItemName } from "features/game/types/game";
import type { BoxContents } from "./openings/getBoxPrizes";

export type DailyRewardOpening = {
  image: string;
  contents: BoxContents;
  vipGiftItem?: InventoryItemName;
};

let opening: DailyRewardOpening | undefined;
const listeners = new Set<() => void>();

/**
 * The daily reward that was just claimed and is still to be shown. Claiming
 * closes the modal it was claimed from, so the reveal can't live in there:
 * <RewardBox /> picks it up from here.
 */
export const setDailyRewardOpening = (next?: DailyRewardOpening) => {
  opening = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);

  return () => {
    listeners.delete(onChange);
  };
};

export const useDailyRewardOpening = () =>
  useSyncExternalStore(
    subscribe,
    () => opening,
    () => undefined,
  );
