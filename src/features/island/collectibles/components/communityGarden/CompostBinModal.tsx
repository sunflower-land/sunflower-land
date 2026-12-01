import React, { useContext, useState } from "react";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { InnerPanel, OuterPanel, Panel } from "components/ui/Panel";
import { ProgressBar } from "components/ui/ProgressBar";
import { SUNNYSIDE } from "assets/sunnyside";
import { Context } from "features/game/GameProvider";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { ClaimReward } from "features/game/expansion/components/ClaimReward";
import { weekResetsAt } from "features/game/lib/factions";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { BUDDY_SLOTS } from "features/game/types/buddies";
import {
  COMMUNITY_HARVEST_TIERS,
  type CommunityHarvestTier,
  getClaimError,
  getCompost,
  getCreditedBuddies,
} from "features/game/types/communityGarden";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import type { CommunityGardenData } from "features/social/actions/buddyData";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys, getObjectEntries } from "lib/object";
import { useNow } from "lib/utils/hooks/useNow";
import { secondsToString } from "lib/utils/time";

const TIERS = getKeys(COMMUNITY_HARVEST_TIERS).map(
  Number,
) as CommunityHarvestTier[];

const BalanceLine: React.FC<{
  name: string;
  given: number;
  received: number;
}> = ({ name, given, received }) => {
  const { t } = useAppTranslation();

  return (
    <p className="text-xs p-1">
      {t("communityGarden.balance", { name, given, received })}
    </p>
  );
};

const HarvestReward: React.FC<{
  tier: CommunityHarvestTier;
  names: string[];
  onClaim: () => void;
}> = ({ tier, names, onClaim }) => {
  const { t } = useAppTranslation();

  return (
    <ClaimReward
      label={t("communityGarden.harvest")}
      reward={{
        id: `community-harvest-${tier}`,
        items: COMMUNITY_HARVEST_TIERS[tier].items,
        wearables: {},
        coins: 0,
        sfl: 0,
        message: t("communityGarden.thanks", { names: names.join(", ") }),
      }}
      onClaim={onClaim}
    />
  );
};

export const CompostBinModal: React.FC<{
  garden: CommunityGardenData;
  onClose: () => void;
}> = ({ garden, onClose }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const now = useNow({ live: true });
  const [claiming, setClaiming] = useState<CommunityHarvestTier>();

  const { slots, profiles, balance } = garden;
  const compost = getCompost({ compost: garden.compost, now });
  const credited = getCreditedBuddies(compost);
  const getName = (farmId: number) =>
    profiles[farmId]?.username ?? `#${farmId}`;

  if (claiming) {
    return (
      <Panel>
        <HarvestReward
          tier={claiming}
          names={credited.map(getName)}
          onClaim={() => {
            gameService.send("garden.harvestClaimed", {
              effect: { type: "garden.harvestClaimed", tier: claiming },
            });
            setClaiming(undefined);
          }}
        />
      </Panel>
    );
  }

  const buddyIds = BUDDY_SLOTS.flatMap((slot) => slots[slot]?.farmId ?? []);

  return (
    <CloseButtonPanel
      title={t("communityGarden.compostBin")}
      onClose={onClose}
      container={OuterPanel}
    >
      <div className="flex flex-col gap-1 max-h-[70vh] overflow-y-auto scrollable">
        <InnerPanel className="flex flex-col gap-1">
          <p className="text-xs p-1">
            {t("communityGarden.compost.description")}
          </p>
          <div className="flex flex-wrap gap-1">
            <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
              {t("communityGarden.compost.resets", {
                time: secondsToString(
                  (weekResetsAt({ date: new Date(now) }) - now) / 1000,
                  { length: "medium" },
                ),
              })}
            </Label>
            <Label type="default">
              {t("communityGarden.compost.harvests", {
                count: compost.harvested,
              })}
            </Label>
            <Label type="default">
              {t("communityGarden.compost.buddies", { count: credited.length })}
            </Label>
          </div>
        </InnerPanel>

        {TIERS.map((tier) => {
          const {
            harvests,
            buddies: required,
            items,
          } = COMMUNITY_HARVEST_TIERS[tier];
          const isClaimed = compost.claimedTiers.includes(tier);

          return (
            <InnerPanel key={tier} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1">
                <Label type="default">
                  {t("communityGarden.tier", { tier })}
                </Label>
                <ProgressBar
                  type="progress"
                  percentage={Math.min(
                    100,
                    (compost.harvested / harvests) * 100,
                  )}
                  formatLength="short"
                  className="relative"
                  style={{ width: PIXEL_SCALE * 15, height: PIXEL_SCALE * 7 }}
                />
              </div>
              <div className="flex flex-wrap justify-between gap-1 px-1 text-xs">
                <span>
                  {t("communityGarden.tier.harvests", {
                    count: Math.min(compost.harvested, harvests),
                    required: harvests,
                  })}
                </span>
                <span>
                  {t("communityGarden.tier.buddies", {
                    count: Math.min(credited.length, required),
                    required,
                  })}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 px-1">
                {getObjectEntries(items).map(([item, amount]) => (
                  <Label
                    key={item}
                    type="warning"
                    icon={ITEM_DETAILS[item].image}
                  >
                    {`${amount} ${getTranslatedItemName(item)}`}
                  </Label>
                ))}
              </div>
              {isClaimed ? (
                <Label type="success" icon={SUNNYSIDE.icons.confirm}>
                  {t("claimed")}
                </Label>
              ) : (
                <Button
                  disabled={!!getClaimError({ compost, tier })}
                  onClick={() => setClaiming(tier)}
                >
                  {t("claim")}
                </Button>
              )}
            </InnerPanel>
          );
        })}

        <InnerPanel className="flex flex-col">
          <Label type="default" icon={SUNNYSIDE.icons.heart}>
            {t("buddies")}
          </Label>
          {buddyIds.length === 0 && (
            <p className="text-xs p-1">{t("communityGarden.noBuddies")}</p>
          )}
          {buddyIds.map((farmId) => (
            <BalanceLine
              key={farmId}
              name={getName(farmId)}
              given={balance?.given[farmId] ?? 0}
              received={balance?.received[farmId] ?? 0}
            />
          ))}
        </InnerPanel>
      </div>
    </CloseButtonPanel>
  );
};
