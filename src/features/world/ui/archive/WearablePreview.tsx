import React from "react";

import { DynamicNFT } from "features/bumpkins/components/DynamicNFT";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import {
  BUMPKIN_ITEM_PART,
  type BumpkinItem,
  type Equipped,
} from "features/game/types/bumpkin";

/**
 * The player's Bumpkin trying a wearable on. Anything that could cover it,
 * such as a hat or a onesie, comes off.
 */
const getTryOnOutfit = (equipped: Equipped, name: BumpkinItem): Equipped => {
  const { background, body, hair, shirt, pants, shoes } = equipped;
  const part = BUMPKIN_ITEM_PART[name];

  return {
    background,
    body,
    hair,
    shoes,
    ...(part !== "dress" && { shirt, pants }),
    [part]: name,
  };
};

export const WearablePreview: React.FC<{
  equipped: Equipped;
  name: BumpkinItem;
}> = ({ equipped, name }) => {
  const outfit = getTryOnOutfit(equipped, name);

  // Portraits leave auras out, so those are shown on the animated Bumpkin
  if (outfit.aura) return <NPCIcon key={name} parts={outfit} width={128} />;

  return (
    <div className="w-32">
      <DynamicNFT key={name} showBackground bumpkinParts={outfit} />
    </div>
  );
};
