import { getWearableArtId } from "features/game/types/wearableReplicas";

export function getImageUrl(wearableId: number) {
  return `wearables/images/${getWearableArtId(wearableId)}.png`;
}
