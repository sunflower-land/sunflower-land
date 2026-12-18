import type { RewardBoxReward } from "features/game/types/rewardBoxes";
import type { BuffName } from "features/game/types/buffs";
import type { InventoryItemName } from "features/game/types/game";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import { ITEM_IDS } from "features/game/types/bumpkin";
import { getImageUrl } from "lib/utils/getImageURLS";
import { formatNumber } from "lib/utils/formatNumber";
import { getKeys } from "lib/object";

import coinsIcon from "assets/icons/coins.webp";
import vipIcon from "assets/icons/vip.webp";
import flowerTokenIcon from "assets/icons/flower_token.webp";
import xpIcon from "assets/icons/xp.png";
import buffIcon from "assets/icons/blue_lightning.png";

export type BoxPrize = {
  image: string;
  label: string;
  item?: InventoryItemName;
};

export type BoxContents = Omit<RewardBoxReward, "weighting"> & {
  xp?: number;
  buff?: BuffName;
};

/** Everything in a reward, as the picture and text to show for it. */
export const getBoxPrizes = (
  reward: BoxContents,
  t: (key: TranslationKeys, args?: Record<string, string>) => string,
): BoxPrize[] => {
  const getLabel = (amount: string, name: string) =>
    t("rewardBox.prize", { amount, name });

  const prizes: BoxPrize[] = [];

  if (reward.flower) {
    prizes.push({
      image: flowerTokenIcon,
      label: getLabel(
        formatNumber(reward.flower, { decimalPlaces: 4 }),
        t("flower"),
      ),
    });
  }

  if (reward.coins) {
    prizes.push({
      image: coinsIcon,
      label: getLabel(formatNumber(reward.coins), t("coins")),
    });
  }

  if (reward.vipDays) {
    prizes.push({
      image: vipIcon,
      label: getLabel(formatNumber(reward.vipDays), t("vipDays")),
    });
  }

  if (reward.xp) {
    prizes.push({
      image: xpIcon,
      label: t("rewardBox.xp", { amount: formatNumber(reward.xp) }),
    });
  }

  if (reward.buff) {
    prizes.push({
      image: buffIcon,
      label: t("rewardBox.buff", { name: reward.buff }),
    });
  }

  getKeys(reward.items ?? {}).forEach((name) =>
    prizes.push({
      item: name,
      image: ITEM_DETAILS[name].image,
      label: getLabel(
        formatNumber(reward.items?.[name] ?? 1),
        getTranslatedItemName(name),
      ),
    }),
  );

  getKeys(reward.wearables ?? {}).forEach((name) =>
    prizes.push({
      image: getImageUrl(ITEM_IDS[name]),
      label: getLabel(
        formatNumber(reward.wearables?.[name] ?? 1),
        getTranslatedItemName(name),
      ),
    }),
  );

  return prizes;
};
