import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import Decimal from "decimal.js-light";
import { ConfirmationModal } from "components/ui/ConfirmationModal";
import { RequirementLabel } from "components/ui/RequirementsLabel";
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
import {
  COMMUNITY_BIN_BUDDIES,
  COMMUNITY_BIN_REQUEST,
  getCommunityBin,
  getDropError,
} from "features/game/types/communityBin";
import type { CommunityBinData } from "features/social/actions/buddyData";
import { useBuddies } from "features/social/hooks/useBuddies";
import { useCommunityBin } from "features/social/hooks/useCommunityBin";
import { getObjectEntries } from "lib/object";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { playActionSound } from "lib/utils/actionSounds";
const _farmId = (state: MachineState) => state.context.farmId;
const _username = (state: MachineState) =>
  state.context.state.username ?? `#${state.context.farmId}`;
const _state = (state: MachineState) => state.context.state;
const _visitorState = (state: MachineState) => state.context.visitorState;
const _visitorId = (state: MachineState) => state.context.visitorId;

type VisitorDialog = "drop" | "requestBuddy";

const RequestBuddyModal: React.FC<{
  ownerId: number;
  ownerName: string;
  now: number;
  onClose: () => void;
}> = ({ ownerId, ownerName, now, onClose }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const visitorState = useSelector(gameService, _visitorState);
  const { buddies, post, pending, error } = useBuddies();

  const request = buddies?.requests.find(
    (request) =>
      request.farmId === ownerId && !isBuddyRequestExpired(request, now),
  );
  const isReceived = request?.direction === "received";
  const type = isReceived ? "buddy.accepted" : "buddy.requested";

  let reason: string | undefined;
  if (!visitorState || !canHaveBuddies({ game: visitorState, now })) {
    reason = t("buddies.requirements", { level: BUDDY_REQUIRED_LEVEL.level });
  } else if (request?.direction === "sent") {
    reason = t("buddies.sent");
  } else if (
    getFreeBuddySlot({ slots: buddies?.slots ?? {}, now }) === undefined
  ) {
    reason = t("buddies.noSlots");
  } else if (
    !isReceived &&
    buddies &&
    !canSendBuddyRequest({ ...buddies, now })
  ) {
    reason = t("buddies.tooManyRequests");
  }

  return (
    <ConfirmationModal
      show
      onHide={onClose}
      onCancel={onClose}
      disabled={!!reason || !buddies || pending}
      messages={[
        t("buddies.request.title", { name: ownerName }),
        ...(error ? [t(error)] : reason ? [reason] : []),
      ]}
      confirmButtonLabel={isReceived ? t("accept") : t("buddies.add")}
      onConfirm={async () => {
        const succeeded = await post(type, ownerId);
        // A sent request stays open to say so
        if (succeeded && isReceived) onClose();
      }}
    />
  );
};

const DropModal: React.FC<{
  data: CommunityBinData;
  ownerName: string;
  now: number;
  onClose: () => void;
}> = ({ data, ownerName, now, onClose }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const owner = useSelector(gameService, _state);
  const ownerId = useSelector(gameService, _farmId);
  const dropper = useSelector(gameService, _visitorState);
  const dropperId = useSelector(gameService, _visitorId);

  if (!dropper || !dropperId) return null;

  const error = getDropError({
    owner,
    ownerId,
    slots: data.slots,
    dropper,
    dropperId,
    bin: data.bin,
    now,
  });

  let reason: string | undefined;
  if (error === "Already dropped today") {
    reason = t("communityBin.drop.already");
  } else if (error === "Bin is full") {
    reason = t("communityBin.drop.full");
  }

  return (
    <ConfirmationModal
      show
      onHide={onClose}
      onCancel={onClose}
      disabled={!!error}
      messages={[
        t("communityBin.drop.title", { name: ownerName }),
        reason ?? t("communityBin.drop.description", { name: ownerName }),
      ]}
      bodyContent={
        <div className="flex flex-wrap gap-1">
          {getObjectEntries(COMMUNITY_BIN_REQUEST).map(([item, amount]) => (
            <RequirementLabel
              key={item}
              type="item"
              item={item}
              balance={dropper.inventory[item] ?? new Decimal(0)}
              requirement={new Decimal(amount ?? 0)}
            />
          ))}
        </div>
      }
      confirmButtonLabel={t("communityBin.drop.button")}
      onConfirm={() => {
        onClose();
        gameService.send({
          type: "communityBin.dropped",
          effect: { type: "communityBin.dropped", farmId: ownerId },
        });
        playActionSound("gift");
      }}
    />
  );
};

/**
 * What a visitor sees on the bin, for the Phaser farm (which draws the art and
 * bar itself): closed once they have dropped or it is full, and today's
 * progress. Undefined until the bin has loaded.
 */
export const useCommunityBinVisitorView = ({
  enabled,
}: {
  enabled: boolean;
}) => {
  const { gameService } = useContext(Context);
  const visitorId = useSelector(gameService, _visitorId);
  const now = useNow({ live: enabled, intervalMs: 60_000 });
  const { data } = useCommunityBin({ enabled });

  if (!data) return undefined;

  const bin = getCommunityBin({ bin: data.bin, now });
  return {
    closed:
      bin.droppedBy.includes(visitorId ?? 0) ||
      bin.droppedBy.length >= COMMUNITY_BIN_BUDDIES,
    percentage: (bin.droppedBy.length / COMMUNITY_BIN_BUDDIES) * 100,
  };
};

/** [VisitorBin] the dialog a visitor's click opens, for the Phaser farm. */
export const CommunityBinVisitorDialog: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const ownerId = useSelector(gameService, _farmId);
  const ownerName = useSelector(gameService, _username);
  const visitorId = useSelector(gameService, _visitorId);
  const now = useNow({ live: true, intervalMs: 60_000 });
  const { data } = useCommunityBin({ enabled: true });
  // Decided on the click, like VisitorBin, so a drop doesn't swap the dialog.
  const [dialog] = useState<VisitorDialog | undefined>(() =>
    data
      ? getBuddySlot({ slots: data.slots, farmId: visitorId ?? 0 }) !==
        undefined
        ? "drop"
        : "requestBuddy"
      : undefined,
  );

  if (dialog === "drop" && data) {
    return (
      <DropModal
        data={data}
        ownerName={ownerName}
        now={now}
        onClose={onClose}
      />
    );
  }

  if (dialog === "requestBuddy") {
    return (
      <RequestBuddyModal
        ownerId={ownerId}
        ownerName={ownerName}
        now={now}
        onClose={onClose}
      />
    );
  }

  return null;
};
