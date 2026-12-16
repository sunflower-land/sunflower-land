import type { RewardBoxReward } from "features/game/types/rewardBoxes";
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

export type BoxPrize = { image: string; label: string };

/** Everything in a reward, as the picture and text to show for it. */
export const getBoxPrizes = (
  reward: Omit<RewardBoxReward, "weighting">,
  t: (key: TranslationKeys) => string,
): BoxPrize[] => {
  const prizes: BoxPrize[] = [];

  if (reward.flower) {
    prizes.push({
      image: flowerTokenIcon,
      label: `${formatNumber(reward.flower, { decimalPlaces: 4 })} x ${t("flower")}`,
    });
  }

  if (reward.coins) {
    prizes.push({
      image: coinsIcon,
      label: `${formatNumber(reward.coins)} x ${t("coins")}`,
    });
  }

  if (reward.vipDays) {
    prizes.push({
      image: vipIcon,
      label: `${formatNumber(reward.vipDays)} x ${t("vipDays")}`,
    });
  }

  getKeys(reward.items ?? {}).forEach((name) =>
    prizes.push({
      image: ITEM_DETAILS[name].image,
      label: `${formatNumber(reward.items?.[name] ?? 1)} x ${getTranslatedItemName(name)}`,
    }),
  );

  getKeys(reward.wearables ?? {}).forEach((name) =>
    prizes.push({
      image: getImageUrl(ITEM_IDS[name]),
      label: `${formatNumber(reward.wearables?.[name] ?? 1)} x ${getTranslatedItemName(name)}`,
    }),
  );

  return prizes;
};
