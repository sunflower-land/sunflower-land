import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { InnerPanel, OuterPanel, Panel } from "components/ui/Panel";
import { ProgressBar } from "components/ui/ProgressBar";
import { SUNNYSIDE } from "assets/sunnyside";
import { Context } from "features/game/GameProvider";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { ClaimReward } from "features/game/expansion/components/ClaimReward";
import { weekResetsAt } from "features/game/lib/factions";
import type { MachineState } from "features/game/lib/gameMachine";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { BUDDY_SLOTS } from "features/game/types/buddies";
import {
  COMMUNITY_HARVEST_TIERS,
  type CommunityHarvestTier,
  getCompost,
  getCreditedBuddies,
} from "features/game/types/communityGarden";
import type { GameState } from "features/game/types/game";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import { useBuddyProfile } from "features/social/hooks/useBuddyProfile";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys, getObjectEntries } from "lib/object";
import { useNow } from "lib/utils/hooks/useNow";
import { secondsToString } from "lib/utils/time";

const _communityGarden = (state: MachineState) =>
  state.context.state.communityGarden;
const _buddies = (state: MachineState) =>
  state.context.state.socialFarming.buddies;

const TIERS = getKeys(COMMUNITY_HARVEST_TIERS).map(
  Number,
) as CommunityHarvestTier[];

type GardenState = Pick<GameState, "communityGarden">;

/** Whether the owner can claim `tier` right now. */
export function canClaimTier({
  game,
  tier,
  now,
}: {
  game: GardenState;
  tier: CommunityHarvestTier;
  now: number;
}) {
  const compost = getCompost({ game, now });
  const { harvests, buddies } = COMMUNITY_HARVEST_TIERS[tier];

  return (
    !compost.claimedTiers.includes(tier) &&
    compost.harvested >= harvests &&
    getCreditedBuddies(compost).length >= buddies
  );
}

const BalanceLine: React.FC<{
  farmId: number;
  given: number;
  received: number;
}> = ({ farmId, given, received }) => {
  const { t } = useAppTranslation();
  const { name } = useBuddyProfile(farmId);

  return (
    <p className="text-xs p-1">
      {t("communityGarden.balance", { name, given, received })}
    </p>
  );
};

/** Names up to four buddies; hooks can't run in a loop. */
const HarvestReward: React.FC<{
  tier: CommunityHarvestTier;
  buddyIds: number[];
  onClaim: () => void;
}> = ({ tier, buddyIds, onClaim }) => {
  const { t } = useAppTranslation();
  const profiles = [
    useBuddyProfile(buddyIds[0]),
    useBuddyProfile(buddyIds[1]),
    useBuddyProfile(buddyIds[2]),
    useBuddyProfile(buddyIds[3]),
  ];
  const names = profiles.slice(0, buddyIds.length).map(({ name }) => name);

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

export const CompostBinModal: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const communityGarden = useSelector(gameService, _communityGarden);
  const buddies = useSelector(gameService, _buddies);
  const now = useNow({ live: true });
  const [claiming, setClaiming] = useState<CommunityHarvestTier>();

  const game = { communityGarden };
  const compost = getCompost({ game, now });
  const credited = getCreditedBuddies(compost);
  const given =
    buddies?.plantedThisWeek?.week === compost.week
      ? buddies.plantedThisWeek.byFarm
      : {};

  const weekStart = new Date(compost.week).getTime();
  // Harvested this week, plus what they planted this week that is still growing
  const getReceived = (farmId: number) =>
    (compost.byBuddy[farmId] ?? 0) +
    Object.values(communityGarden?.plots ?? {}).filter(
      (plot) => plot?.farmId === farmId && plot.plantedAt >= weekStart,
    ).length;

  if (claiming) {
    return (
      <Panel>
        <HarvestReward
          tier={claiming}
          buddyIds={credited.slice(0, 4)}
          onClaim={() => {
            gameService.send("garden.harvestClaimed", { tier: claiming });
            setClaiming(undefined);
          }}
        />
      </Panel>
    );
  }

  const slots = BUDDY_SLOTS.flatMap((slot) => buddies?.slots[slot] ?? []);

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
                  disabled={!canClaimTier({ game, tier, now })}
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
          {slots.length === 0 && (
            <p className="text-xs p-1">{t("communityGarden.noBuddies")}</p>
          )}
          {slots.map(({ farmId }) => (
            <BalanceLine
              key={farmId}
              farmId={farmId}
              given={given[farmId] ?? 0}
              received={getReceived(farmId)}
            />
          ))}
        </InnerPanel>
      </div>
    </CloseButtonPanel>
  );
};
