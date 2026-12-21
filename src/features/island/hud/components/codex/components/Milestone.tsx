import React from "react";
import { SUNNYSIDE } from "assets/sunnyside";
import classNames from "classnames";
import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import { type BumpkinItem, ITEM_IDS } from "features/game/types/bumpkin";
import type { GameState } from "features/game/types/game";

import chest from "assets/icons/chest.png";
import { Button } from "components/ui/Button";
import {
  MILESTONES,
  isInventoryItemReward,
  type MilestoneName,
} from "features/game/types/milestones";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import type { BuffLabel } from "features/game/types";
import { SquareIcon } from "components/ui/SquareIcon";
import { isCodexBuffActive } from "features/game/lib/boostWindows";
import { useNow } from "lib/utils/hooks/useNow";
import { getKeys } from "lib/object";
import { BUMPKIN_ITEM_BUFF_LABELS } from "features/game/types/bumpkinItemBuffs";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getImageUrl } from "lib/utils/getImageURLS";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { ResizableBar } from "components/ui/ProgressBar";

import TwilightAnglerfish from "assets/fish/twilight_anglerfish_trophy.png";
import StarlightTuna from "assets/fish/starlight_tuna_trophy.png";
import RadiantRay from "assets/fish/radiant_ray_trophy.png";
import PhantomBarracuda from "assets/fish/phantom_barracuda_trophy.png";
import GildedSwordfish from "assets/fish/gilded_swordfish_trophy.png";

export const MilestonePanel: React.FC<{
  name: MilestoneName;
  state: GameState;
  onClaim: () => void;
  onBack: () => void;
}> = ({ name, state, onClaim, onBack }) => {
  const { t } = useAppTranslation();
  // Live, so the farm buff shows as off when a chapter starts
  const now = useNow({ live: true });
  const isBuffActive = isCodexBuffActive(state, now);

  const milestone = MILESTONES[name];
  const isClaimed = !!state.milestones[name];
  const percentageComplete = milestone.percentageComplete({ game: state, now });

  // Currently only supporting one reward per milestone. None is the farm buff.
  const reward = getKeys(milestone.reward)[0];
  const isItem = !!reward && isInventoryItemReward(reward);

  const getDetails = () => {
    if (milestone.startsFarmBuff) {
      return {
        title: t("codex.farmBuff"),
        image: SUNNYSIDE.icons.lightning,
        type: undefined,
      };
    }
    if (isItem) {
      return {
        title: `${milestone.reward[reward]} x ${getTranslatedItemName(reward)}`,
        image: ITEM_DETAILS[reward].image,
        type: undefined,
      };
    }
    return {
      title: reward,
      image: getImageUrl(ITEM_IDS[reward as BumpkinItem]),
      type: t("wearable"),
    };
  };
  const { title, image, type } = getDetails();

  const buffLabel: BuffLabel[] | undefined = milestone.startsFarmBuff
    ? [
        {
          shortDescription: t("codex.farmBuff.speed"),
          labelType: "info",
          boostTypeIcon: SUNNYSIDE.icons.stopwatch,
        },
      ]
    : BUMPKIN_ITEM_BUFF_LABELS[reward as BumpkinItem];

  const nonSeasonalMarvels = [
    TwilightAnglerfish,
    StarlightTuna,
    RadiantRay,
    PhantomBarracuda,
    GildedSwordfish,
  ];

  return (
    <InnerPanel className="mx-2">
      <div
        className="flex items-center mt-1"
        style={{
          height: `${PIXEL_SCALE * 11}px`,
        }}
      >
        <img
          src={SUNNYSIDE.icons.arrow_left}
          className="cursor-pointer flex-none"
          onClick={onBack}
          style={{
            width: `${PIXEL_SCALE * 11}px`,
          }}
        />
        <p className="ml-2">{title}</p>
      </div>
      <div className="flex pt-1 mb-1 mt-2">
        {type ? (
          <img
            src={image}
            className="w-1/3 h-1/3 rounded-md mr-2 ml-0.5"
            alt={title}
          />
        ) : (
          // Item art is small, so it isn't stretched like a wearable's portrait
          <div className="w-1/4 shrink-0 flex items-center justify-center mr-2">
            <SquareIcon icon={image} width={16} />
          </div>
        )}
        <div className="space-y-2 mr-1">
          <div className="flex flex-col space-y-1">
            {buffLabel && (
              <div className="flex flex-col gap-1">
                {buffLabel.map(
                  (
                    {
                      labelType,
                      boostTypeIcon,
                      boostedItemIcon,
                      shortDescription,
                    },
                    index,
                  ) => (
                    <Label
                      key={index}
                      type={labelType}
                      icon={boostTypeIcon}
                      secondaryIcon={boostedItemIcon}
                    >
                      {shortDescription}
                    </Label>
                  ),
                )}
              </div>
            )}
            {type && <Label type="default">{type}</Label>}
          </div>

          <div>
            {milestone.startsFarmBuff && (
              <p className="text-xxs mb-2">{t("codex.farmBuff.description")}</p>
            )}
            {milestone.startsFarmBuff && isClaimed && (
              <Label
                type={isBuffActive ? "success" : "formula"}
                className="mb-2"
              >
                {t(isBuffActive ? "codex.farmBuff.on" : "codex.farmBuff.off")}
              </Label>
            )}
            <p className="text-xxs mb-1">{milestone.task}</p>
            {reward === "Luminous Anglerfish Topper" && (
              <div className="flex items-center flex-wrap mb-2">
                {nonSeasonalMarvels.map((name) => (
                  <img
                    key={name}
                    src={name}
                    className="h-7 sm:h-8 mr-1 sm:mr-1.5 mt-0.5"
                  />
                ))}
              </div>
            )}
            <div className="relative inline-block mt-1">
              <ResizableBar
                type="progress"
                outerDimensions={{
                  width: 57,
                  height: 7,
                }}
                percentage={percentageComplete}
              />
              <img
                src={chest}
                alt="Treasure Chest"
                style={{
                  width: "22px",
                  top: "-1px",
                  right: "-14px",
                }}
                className={classNames("absolute", {
                  ready: percentageComplete === 100 && !isClaimed,
                })}
              />
            </div>
          </div>
        </div>
      </div>
      {!isClaimed && (
        <Button onClick={onClaim} disabled={percentageComplete < 100}>
          <div className="flex items-center">
            <img src={chest} className="mr-1" />
            <span>{t("detail.Claim.Reward")}</span>
          </div>
        </Button>
      )}
    </InnerPanel>
  );
};
