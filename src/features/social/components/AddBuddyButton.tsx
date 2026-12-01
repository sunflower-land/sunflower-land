import React, { useContext } from "react";
import { useSelector } from "@xstate/react";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { SUNNYSIDE } from "assets/sunnyside";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  BUDDY_REQUIRED_LEVEL,
  canHaveBuddies,
  getActiveBuddyRequests,
  getBuddySlot,
  getFreeBuddySlot,
} from "features/game/types/buddies";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { useBuddies } from "../hooks/useBuddies";

const _canHaveBuddies = (now: number) => (state: MachineState) =>
  canHaveBuddies({
    game: state.context.visitorState ?? state.context.state,
    now,
  });

export const AddBuddyButton: React.FC<{ farmId: number }> = ({ farmId }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const { hasAccess, socialFarming } = useBuddies();
  // Slot locks and request expiry are days long
  const now = useNow({ live: true, intervalMs: 60_000 });
  const isEligible = useSelector(gameService, _canHaveBuddies(now));

  if (!hasAccess) return null;

  if (getBuddySlot({ socialFarming, farmId }) !== undefined) {
    return (
      <div className="flex w-full px-1 mt-1">
        <Label type="default" icon={SUNNYSIDE.icons.heart} className="ml-2">
          {t("buddies.isBuddy")}
        </Label>
      </div>
    );
  }

  const request = getActiveBuddyRequests({ socialFarming, now })[farmId];
  const hasFreeSlot = getFreeBuddySlot({ socialFarming, now }) !== undefined;
  const isReceived = request?.direction === "received";

  const send = (type: "buddy.requested" | "buddy.accepted") =>
    gameService.send(type, { effect: { type, farmId } });

  let label = t("buddies.add");
  if (isReceived) label = t("accept");
  if (request?.direction === "sent") label = t("buddies.sent");

  let reason: string | undefined;
  if (!isEligible) {
    reason = t("buddies.requirements", { level: BUDDY_REQUIRED_LEVEL.level });
  } else if (!hasFreeSlot) {
    reason = t("buddies.noSlots");
  }

  return (
    <div className="flex items-center justify-between w-full pl-2 pr-1 mt-1 gap-2">
      <span className="text-xxs">
        {reason ?? (isReceived ? t("buddies.received") : "")}
      </span>
      <Button
        className="flex w-fit h-9 items-center mr-0.5"
        disabled={!!reason || request?.direction === "sent"}
        onClick={() => send(isReceived ? "buddy.accepted" : "buddy.requested")}
      >
        <div className="flex items-center px-1">
          <img
            src={SUNNYSIDE.icons.heart}
            className="w-5 mr-1 object-contain"
            alt=""
          />
          <span className="text-xs">{label}</span>
        </div>
      </Button>
    </div>
  );
};
