import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import { Button } from "components/ui/Button";
import { ConfirmationModal } from "components/ui/ConfirmationModal";
import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import { SUNNYSIDE } from "assets/sunnyside";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  BUDDY_REQUIRED_LEVEL,
  BUDDY_SLOT_LOCK_MS,
  BUDDY_SLOTS,
  type BuddyRequest,
  canHaveBuddies,
  getActiveBuddyRequests,
  getFreeBuddySlot,
  isBuddySlotLocked,
} from "features/game/types/buddies";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { secondsToString } from "lib/utils/time";
import { useBuddies } from "../hooks/useBuddies";
import { useBuddyProfile } from "../hooks/useBuddyProfile";

const _canHaveBuddies = (now: number) => (state: MachineState) =>
  canHaveBuddies({
    game: state.context.visitorState ?? state.context.state,
    now,
  });

const BuddyRow: React.FC<{
  farmId: number;
  caption?: string;
  onClick: () => void;
  children?: React.ReactNode;
}> = ({ farmId, caption, onClick, children }) => {
  const { name, clothing } = useBuddyProfile(farmId);

  return (
    <InnerPanel className="flex items-center justify-between gap-2">
      <div
        className="flex items-center gap-2 min-w-0 cursor-pointer"
        onClick={onClick}
      >
        {clothing ? (
          <NPCIcon parts={clothing} />
        ) : (
          <img src={SUNNYSIDE.icons.player} className="w-6 m-1.5" alt="" />
        )}
        <div className="flex flex-col min-w-0">
          <span className="text-xs break-words">{name}</span>
          {caption && <span className="text-xxs">{caption}</span>}
        </div>
      </div>
      <div className="flex gap-1">{children}</div>
    </InnerPanel>
  );
};

const RemoveBuddyModal: React.FC<{
  farmId: number;
  onClose: () => void;
  onConfirm: () => void;
}> = ({ farmId, onClose, onConfirm }) => {
  const { t } = useAppTranslation();
  const { name, clothing } = useBuddyProfile(farmId);

  return (
    <ConfirmationModal
      show
      onHide={onClose}
      onCancel={onClose}
      onConfirm={onConfirm}
      bumpkinParts={clothing}
      confirmButtonLabel={t("remove")}
      messages={[
        t("buddies.remove.title", { name }),
        t("buddies.remove.description", {
          time: secondsToString(BUDDY_SLOT_LOCK_MS / 1000, { length: "short" }),
        }),
      ]}
    />
  );
};

export const BuddyList: React.FC<{
  navigateToPlayer: (farmId: number) => void;
}> = ({ navigateToPlayer }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const { socialFarming } = useBuddies();
  const now = useNow({ live: true, intervalMs: 60_000 });
  const isEligible = useSelector(gameService, _canHaveBuddies(now));
  const [removing, setRemoving] = useState<number>();

  const requests = Object.entries(
    getActiveBuddyRequests({ socialFarming, now }),
  ) as [string, BuddyRequest][];
  const hasFreeSlot = getFreeBuddySlot({ socialFarming, now }) !== undefined;

  const send = (
    type: "buddy.accepted" | "buddy.declined" | "buddy.removed",
    farmId: number,
  ) => gameService.send(type, { effect: { type, farmId } });

  return (
    <div className="flex flex-col gap-1 max-h-[400px] overflow-y-auto scrollable">
      {removing !== undefined && (
        <RemoveBuddyModal
          farmId={removing}
          onClose={() => setRemoving(undefined)}
          onConfirm={() => {
            send("buddy.removed", removing);
            setRemoving(undefined);
          }}
        />
      )}

      {requests.length > 0 && (
        <InnerPanel className="flex flex-col gap-1">
          <Label type="default">{t("buddies.requests")}</Label>
          {requests.map(([id, { direction }]) => {
            const farmId = Number(id);
            const isReceived = direction === "received";

            return (
              <BuddyRow
                key={id}
                farmId={farmId}
                caption={isReceived ? t("buddies.received") : t("buddies.sent")}
                onClick={() => navigateToPlayer(farmId)}
              >
                {isReceived && (
                  <>
                    <Button
                      variant="secondary"
                      className="w-fit h-9"
                      onClick={() => send("buddy.declined", farmId)}
                    >
                      <span className="text-xs px-1">
                        {t("buddies.decline")}
                      </span>
                    </Button>
                    <Button
                      className="w-fit h-9"
                      disabled={!isEligible || !hasFreeSlot}
                      onClick={() => send("buddy.accepted", farmId)}
                    >
                      <span className="text-xs px-1">{t("accept")}</span>
                    </Button>
                  </>
                )}
              </BuddyRow>
            );
          })}
        </InnerPanel>
      )}

      <InnerPanel className="flex flex-col gap-1">
        <Label type="default" icon={SUNNYSIDE.icons.heart}>
          {t("buddies")}
        </Label>
        <p className="text-xs p-1">
          {isEligible
            ? t("buddies.description", { count: BUDDY_SLOTS.length })
            : t("buddies.requirements", { level: BUDDY_REQUIRED_LEVEL.level })}
        </p>
        {BUDDY_SLOTS.map((slot) => {
          const buddy = socialFarming.buddies?.slots[slot];

          if (buddy) {
            return (
              <BuddyRow
                key={slot}
                farmId={buddy.farmId}
                onClick={() => navigateToPlayer(buddy.farmId)}
              >
                <Button
                  variant="secondary"
                  className="w-fit h-9"
                  onClick={() => setRemoving(buddy.farmId)}
                >
                  <span className="text-xs px-1">{t("remove")}</span>
                </Button>
              </BuddyRow>
            );
          }

          const isLocked = isBuddySlotLocked({ socialFarming, slot, now });
          const unlocksAt = socialFarming.buddies?.slotLockedUntil?.[slot] ?? 0;

          return (
            <InnerPanel key={slot} className="flex items-center gap-2">
              <img
                src={isLocked ? SUNNYSIDE.icons.lock : SUNNYSIDE.icons.plus}
                className="w-6 m-1.5 object-contain"
                alt=""
              />
              <div className="flex flex-col">
                <span className="text-xs">
                  {isLocked ? t("buddies.lockedSlot") : t("buddies.emptySlot")}
                </span>
                <span className="text-xxs">
                  {isLocked
                    ? t("buddies.unlocksIn", {
                        time: secondsToString((unlocksAt - now) / 1000, {
                          length: "medium",
                        }),
                      })
                    : t("buddies.emptySlot.description")}
                </span>
              </div>
            </InnerPanel>
          );
        })}
      </InnerPanel>
    </div>
  );
};
