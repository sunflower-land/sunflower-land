import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import { Loading } from "features/auth/components/Loading";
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
  canHaveBuddies,
  getFreeBuddySlot,
  isBuddyRequestExpired,
  isBuddySlotLocked,
} from "features/game/types/buddies";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { playActionSound } from "lib/utils/actionSounds";
import { secondsToString } from "lib/utils/time";
import { useBuddies } from "../hooks/useBuddies";
import type { BuddiesData } from "../actions/buddyData";

const _canHaveBuddies = (now: number) => (state: MachineState) =>
  canHaveBuddies({
    game: state.context.visitorState ?? state.context.state,
    now,
  });

type Profile = BuddiesData["profiles"][number];

const BuddyRow: React.FC<{
  farmId: number;
  profile?: Profile;
  caption?: string;
  onClick: () => void;
  children?: React.ReactNode;
}> = ({ farmId, profile, caption, onClick, children }) => {
  const clothing = profile?.clothing;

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
          <span className="text-xs break-words">
            {profile?.username ?? `#${farmId}`}
          </span>
          {caption && <span className="text-xxs">{caption}</span>}
        </div>
      </div>
      <div className="flex gap-1">{children}</div>
    </InnerPanel>
  );
};

const RemoveBuddyModal: React.FC<{
  farmId: number;
  profile?: Profile;
  onClose: () => void;
  onConfirm: () => void;
}> = ({ farmId, profile, onClose, onConfirm }) => {
  const { t } = useAppTranslation();

  return (
    <ConfirmationModal
      show
      onHide={onClose}
      onCancel={onClose}
      onConfirm={onConfirm}
      bumpkinParts={profile?.clothing}
      confirmButtonLabel={t("remove")}
      messages={[
        t("buddies.remove.title", {
          name: profile?.username ?? `#${farmId}`,
        }),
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
  const { buddies, loadFailed, reload, post, pending, error } = useBuddies();
  const now = useNow({ live: true, intervalMs: 60_000 });
  const isEligible = useSelector(gameService, _canHaveBuddies(now));
  const [removing, setRemoving] = useState<number>();

  if (loadFailed) {
    return (
      <InnerPanel className="flex flex-col gap-2 p-1">
        <Label type="danger">{t("buddies.error")}</Label>
        <Button onClick={reload}>{t("reload")}</Button>
      </InnerPanel>
    );
  }

  if (!buddies) {
    return (
      <InnerPanel>
        <Loading />
      </InnerPanel>
    );
  }

  const { slots, profiles } = buddies;
  const requests = buddies.requests.filter(
    (request) => !isBuddyRequestExpired(request, now),
  );
  const hasFreeSlot = getFreeBuddySlot({ slots, now }) !== undefined;

  return (
    <div className="flex flex-col gap-1 max-h-[400px] overflow-y-auto scrollable">
      {removing !== undefined && (
        <RemoveBuddyModal
          farmId={removing}
          profile={profiles[removing]}
          onClose={() => setRemoving(undefined)}
          onConfirm={() => {
            post("buddy.removed", removing).then((ok) => {
              if (ok) playActionSound("pickup_item");
            });
            setRemoving(undefined);
          }}
        />
      )}

      {error && <Label type="danger">{t(error)}</Label>}

      {requests.length > 0 && (
        <InnerPanel className="flex flex-col gap-1">
          <Label type="default">{t("buddies.requests")}</Label>
          {requests.map(({ farmId, direction }) => {
            const isReceived = direction === "received";

            return (
              <BuddyRow
                key={farmId}
                farmId={farmId}
                profile={profiles[farmId]}
                caption={isReceived ? t("buddies.received") : t("buddies.sent")}
                onClick={() => navigateToPlayer(farmId)}
              >
                {isReceived && (
                  <>
                    <Button
                      variant="secondary"
                      className="w-fit h-9"
                      disabled={pending}
                      onClick={() => post("buddy.declined", farmId)}
                    >
                      <span className="text-xs px-1">
                        {t("buddies.decline")}
                      </span>
                    </Button>
                    <Button
                      className="w-fit h-9"
                      disabled={!isEligible || !hasFreeSlot || pending}
                      onClick={async () => {
                        const ok = await post("buddy.accepted", farmId);
                        playActionSound(ok ? "confirm" : "refuse");
                      }}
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
        <Label type="default">{t("buddies")}</Label>
        <p className="text-xs p-1">
          {isEligible
            ? t("buddies.description", { count: BUDDY_SLOTS.length })
            : t("buddies.requirements", { level: BUDDY_REQUIRED_LEVEL.level })}
        </p>
        {BUDDY_SLOTS.map((slot) => {
          const { farmId, lockedUntil = 0 } = slots[slot] ?? {};

          if (farmId !== undefined) {
            return (
              <BuddyRow
                key={slot}
                farmId={farmId}
                profile={profiles[farmId]}
                onClick={() => navigateToPlayer(farmId)}
              >
                <Button
                  variant="secondary"
                  className="w-fit h-9"
                  disabled={pending}
                  onClick={() => setRemoving(farmId)}
                >
                  <span className="text-xs px-1">{t("remove")}</span>
                </Button>
              </BuddyRow>
            );
          }

          const isLocked = isBuddySlotLocked({ slots, slot, now });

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
                        time: secondsToString((lockedUntil - now) / 1000, {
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
