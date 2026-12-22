import React, { useContext } from "react";
import { useSelector } from "@xstate/react";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  BUDDY_REQUIRED_LEVEL,
  canHaveBuddies,
  canSendBuddyRequest,
  getBuddySlot,
  getFreeBuddySlot,
  isBuddyRequestExpired,
} from "features/game/types/buddies";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { playActionSound } from "lib/utils/actionSounds";
import { useBuddies } from "../hooks/useBuddies";

const _canHaveBuddies = (now: number) => (state: MachineState) =>
  canHaveBuddies({
    game: state.context.visitorState ?? state.context.state,
    now,
  });

export const AddBuddyButton: React.FC<{ farmId: number }> = ({ farmId }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const { hasAccess, buddies, post, pending, error } = useBuddies();
  // Slot locks and request expiry are days long
  const now = useNow({ live: true, intervalMs: 60_000 });
  const isEligible = useSelector(gameService, _canHaveBuddies(now));

  if (!hasAccess || !buddies) return null;

  const { slots, requests } = buddies;

  if (getBuddySlot({ slots, farmId }) !== undefined) {
    return (
      <div className="flex w-full px-1 mt-1">
        <Label type="default" className="ml-2">
          {t("buddies.isBuddy")}
        </Label>
      </div>
    );
  }

  const request = requests.find(
    (request) =>
      request.farmId === farmId && !isBuddyRequestExpired(request, now),
  );
  const hasFreeSlot = getFreeBuddySlot({ slots, now }) !== undefined;
  const isReceived = request?.direction === "received";

  let label = t("buddies.add");
  if (isReceived) label = t("accept");
  if (request?.direction === "sent") label = t("buddies.sent");

  let reason: string | undefined;
  if (!isEligible) {
    reason = t("buddies.requirements", { level: BUDDY_REQUIRED_LEVEL.level });
  } else if (!hasFreeSlot) {
    reason = t("buddies.noSlots");
  } else if (
    !isReceived &&
    !request &&
    !canSendBuddyRequest({ slots, requests, now })
  ) {
    reason = t("buddies.tooManyRequests");
  }

  return (
    <div className="flex items-center justify-between w-full pl-2 pr-1 mt-1 gap-2">
      {error ? (
        <Label type="danger">{t(error)}</Label>
      ) : (
        <span className="text-xxs">
          {reason ?? (isReceived ? t("buddies.received") : "")}
        </span>
      )}
      <Button
        className="flex w-fit h-9 items-center mr-0.5"
        disabled={!!reason || pending || request?.direction === "sent"}
        onClick={async () => {
          const ok = await post(
            isReceived ? "buddy.accepted" : "buddy.requested",
            farmId,
          );
          playActionSound(ok ? "confirm" : "refuse");
        }}
      >
        <span className="text-xs px-1">{label}</span>
      </Button>
    </div>
  );
};
