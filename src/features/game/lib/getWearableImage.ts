import { type BumpkinItem, ITEM_IDS } from "features/game/types/bumpkin";
import { getWearableArtId } from "features/game/types/wearableReplicas";

export const getWearableImage = (item: BumpkinItem) => {
  const id = getWearableArtId(ITEM_IDS[item]);

  return new URL(`/src/assets/wearables/${id}.webp`, import.meta.url).href;
};
