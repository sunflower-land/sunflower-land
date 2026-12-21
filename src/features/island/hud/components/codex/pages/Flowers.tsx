import React, { useState } from "react";
import { SimpleBox } from "../SimpleBox";
import { Label } from "components/ui/Label";
import { getKeys } from "lib/object";
import { ITEM_DETAILS } from "features/game/types/images";
import {
  FLOWER_MILESTONES,
  type MilestoneName,
} from "features/game/types/milestones";
import { MilestoneList } from "../components/MilestoneList";
import { SectionReward } from "../components/SectionReward";
import { hasFeatureAccess } from "lib/flags";
import { SUNNYSIDE } from "assets/sunnyside";
import type { GameState } from "features/game/types/game";
import { FLOWERS, type FlowerName } from "features/game/types/flowers";
import { getFlowerBySeed } from "../lib/utils";
import { Detail } from "../components/Detail";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { InnerPanel } from "components/ui/Panel";
import classNames from "classnames";

const FLOWERS_BY_SEED = getFlowerBySeed();

type Props = {
  onMilestoneReached: (milestoneName: MilestoneName) => void;
  state: GameState;
};

function getTotalFlowersFound(farmActivity: GameState["farmActivity"]) {
  return getKeys(FLOWERS).reduce((total, flower) => {
    return total + (farmActivity[`${flower} Harvested`] ?? 0);
  }, 0);
}

export const Flowers: React.FC<Props> = ({ onMilestoneReached, state }) => {
  const [selectedFlower, setSelectedFlower] = useState<FlowerName>();
  const { t } = useAppTranslation();

  const { farmActivity, flowers } = state;
  const { discovered } = flowers;

  const crossBreeds = (selectedFlower && discovered[selectedFlower]) ?? [];

  const [foundFlowersCount] = useState<number>(() =>
    getTotalFlowersFound(farmActivity),
  );

  if (selectedFlower) {
    return (
      <Detail
        name={selectedFlower}
        caught={
          (farmActivity[`${selectedFlower} Harvested`] ?? 0) > 0 ||
          (discovered[selectedFlower] ?? []).length > 0
        }
        onBack={() => setSelectedFlower(undefined)}
        additionalLabels={
          <>
            <Label
              type="default"
              className="px-0.5 text-xxs"
              icon={SUNNYSIDE.icons.seedling}
            >
              {`${farmActivity[`${selectedFlower} Harvested`] ?? 0} Found`}
            </Label>
            <Label
              type="chill"
              className="px-0.5 text-xxs whitespace-nowrap"
              icon={ITEM_DETAILS[FLOWERS[selectedFlower].seed].image}
            >
              {FLOWERS[selectedFlower].seed}
            </Label>
            {crossBreeds.map((crossbreed) => (
              <Label
                key={crossbreed}
                type="formula"
                className="px-0.5 text-xxs whitespace-nowrap"
                icon={ITEM_DETAILS[crossbreed].image}
              >
                {crossbreed}
              </Label>
            ))}
          </>
        }
        state={state}
      />
    );
  }

  const showRewards = hasFeatureAccess(state, "ARCHIVE_ISLAND");

  const list = (
    <InnerPanel
      className={classNames("flex flex-col", {
        "h-full overflow-y-auto scrollable": !showRewards,
      })}
    >
      <div className="space-y-2 mt-1">
        <div className="flex flex-col space-y-2">
          <Label type="formula" className="ml-1.5">
            {`${t("flowers.found")}: ${foundFlowersCount}`}
          </Label>
        </div>
        <div className="flex flex-col">
          {getKeys(FLOWERS_BY_SEED).map((type) => {
            const typeIcon = ITEM_DETAILS[FLOWERS_BY_SEED[type][0]].image;

            return (
              <div key={type} className="flex flex-col mb-2">
                <Label
                  type="default"
                  className="capitalize ml-3"
                  icon={typeIcon}
                >
                  {type}
                </Label>
                {showRewards && <SectionReward section={type} state={state} />}
                <div className="flex flex-wrap">
                  {FLOWERS_BY_SEED[type].map((name) => (
                    <SimpleBox
                      silhouette={
                        !farmActivity[`${name} Harvested`] &&
                        (discovered[name] ?? []).length < 1
                      }
                      inventoryCount={state.inventory[name]?.toNumber()}
                      onClick={() => setSelectedFlower(name)}
                      key={name}
                      image={ITEM_DETAILS[name].image}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </InnerPanel>
  );

  if (!showRewards) return list;

  return (
    <div className="flex flex-col h-full overflow-y-auto scrollable pr-1 gap-2">
      <MilestoneList
        title={t("codex.milestones")}
        icon={ITEM_DETAILS["Red Pansy"].image}
        names={getKeys(FLOWER_MILESTONES)}
        state={state}
        onMilestoneReached={onMilestoneReached}
      />
      {list}
    </div>
  );
};
