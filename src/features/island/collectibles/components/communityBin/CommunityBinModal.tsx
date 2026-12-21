import React, { useContext, useState } from "react";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { InnerPanel, OuterPanel, Panel } from "components/ui/Panel";
import { ResizableBar } from "components/ui/ProgressBar";
import { SUNNYSIDE } from "assets/sunnyside";
import { Context } from "features/game/GameProvider";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { ClaimReward } from "features/game/expansion/components/ClaimReward";
import { BUDDY_SLOTS } from "features/game/types/buddies";
import {
  COMMUNITY_BIN_BUDDIES,
  COMMUNITY_BIN_REQUEST,
  COMMUNITY_BIN_REWARD,
  getClaimError,
  getCommunityBin,
} from "features/game/types/communityBin";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import { useCommunityBin } from "features/social/hooks/useCommunityBin";
import { discoveryModalManager } from "features/social/lib/discoveryModalManager";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getObjectEntries } from "lib/object";
import { useNow } from "lib/utils/hooks/useNow";
import { secondsToString, secondsTillReset } from "lib/utils/time";

/** The owner's view of their bin. Its data loads when this opens. */
export const CommunityBinModal: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const now = useNow({ live: true });
  const [isClaiming, setIsClaiming] = useState(false);
  const { data, loadFailed, refresh } = useCommunityBin({ enabled: true });

  const bin = getCommunityBin({ bin: data?.bin, now });
  const getName = (farmId: number) =>
    data?.profiles[farmId]?.username ?? `#${farmId}`;

  if (isClaiming) {
    return (
      <Panel>
        <ClaimReward
          label={t("communityBin")}
          reward={{
            id: `community-bin-${bin.day}`,
            items: COMMUNITY_BIN_REWARD,
            wearables: {},
            coins: 0,
            sfl: 0,
            message: t("communityBin.thanks", {
              names: bin.droppedBy.map(getName).join(", "),
            }),
          }}
          onClaim={() => {
            gameService.send({
              type: "communityBin.claimed",
              effect: { type: "communityBin.claimed" },
            });
            onClose();
          }}
        />
      </Panel>
    );
  }

  const hasBuddies = BUDDY_SLOTS.some(
    (slot) => data?.slots[slot]?.farmId !== undefined,
  );

  return (
    <CloseButtonPanel
      title={t("communityBin")}
      onClose={onClose}
      container={OuterPanel}
    >
      <div className="flex flex-col gap-1 max-h-[70vh] overflow-y-auto scrollable">
        <InnerPanel className="flex flex-col gap-1">
          <p className="text-xs p-1">
            {t("communityBin.description", { count: COMMUNITY_BIN_BUDDIES })}
          </p>
          <div className="flex flex-wrap gap-1">
            {getObjectEntries(COMMUNITY_BIN_REQUEST).map(([item, amount]) => (
              <Label key={item} type="default" icon={ITEM_DETAILS[item].image}>
                {`${amount} ${getTranslatedItemName(item)}`}
              </Label>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
              {t("communityBin.resets", {
                time: secondsToString(secondsTillReset(now), {
                  length: "medium",
                }),
              })}
            </Label>
          </div>
        </InnerPanel>

        {loadFailed && (
          <InnerPanel className="flex flex-col gap-1">
            <p className="text-xs p-1">{t("communityBin.loadFailed")}</p>
            <Button onClick={refresh}>{t("reload")}</Button>
          </InnerPanel>
        )}

        {!data && !loadFailed && (
          <InnerPanel>
            <p className="text-xs p-1 loading">{t("loading")}</p>
          </InnerPanel>
        )}

        {data && (
          <InnerPanel className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1">
              <Label type="default">
                {t("communityBin.progress", {
                  count: Math.min(bin.droppedBy.length, COMMUNITY_BIN_BUDDIES),
                  required: COMMUNITY_BIN_BUDDIES,
                })}
              </Label>
              <ResizableBar
                percentage={
                  (bin.droppedBy.length / COMMUNITY_BIN_BUDDIES) * 100
                }
                type="progress"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 px-1">
              {getObjectEntries(COMMUNITY_BIN_REWARD).map(([item, amount]) => (
                <Label
                  key={item}
                  type="warning"
                  icon={ITEM_DETAILS[item].image}
                >
                  {`${amount} ${getTranslatedItemName(item)}`}
                </Label>
              ))}
            </div>
            {bin.claimed ? (
              <Label type="success" icon={SUNNYSIDE.icons.confirm}>
                {t("claimed")}
              </Label>
            ) : (
              <Button
                disabled={!!getClaimError(bin)}
                onClick={() => setIsClaiming(true)}
              >
                {t("claim")}
              </Button>
            )}
          </InnerPanel>
        )}

        {data && (
          <InnerPanel className="flex flex-col">
            <Label type="default">{t("communityBin.droppedToday")}</Label>
            {bin.droppedBy.length === 0 && (
              <p className="text-xs p-1">{t("communityBin.nobodyYet")}</p>
            )}
            {bin.droppedBy.map((farmId) => (
              <p key={farmId} className="text-xs p-1">
                {getName(farmId)}
              </p>
            ))}
          </InnerPanel>
        )}

        {data && !hasBuddies && (
          <InnerPanel className="flex flex-col gap-1">
            <p className="text-xs p-1">{t("communityBin.noBuddies")}</p>
            <Button
              onClick={() => {
                onClose();
                discoveryModalManager.open("search");
              }}
            >
              {t("buddies.find")}
            </Button>
          </InnerPanel>
        )}
      </div>
    </CloseButtonPanel>
  );
};
