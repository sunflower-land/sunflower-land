import React, { useContext } from "react";
import { useSelector } from "@xstate/react";
import { SmallBox } from "components/ui/SmallBox";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  getDropError,
  isCommunityBinPlaced,
} from "features/game/types/communityBin";
import { ITEM_DETAILS } from "features/game/types/images";
import { useCommunityBin } from "features/social/hooks/useCommunityBin";
import { hasFeatureAccess } from "lib/flags";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";

const _state = (state: MachineState) => state.context.state;
const _ownerId = (state: MachineState) => state.context.farmId;
const _visitorState = (state: MachineState) => state.context.visitorState;
const _visitorId = (state: MachineState) => state.context.visitorId;
const _hasBin = (state: MachineState) =>
  hasFeatureAccess(state.context.state, "BUDDIES") &&
  isCommunityBinPlaced(state.context.state);

/** The visitor guide's row for a buddy who can drop into the bin today. */
export const BinTask: React.FC = () => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  // Live, so the bin opens again after UTC midnight
  const now = useNow({ live: true, intervalMs: 60_000 });
  const owner = useSelector(gameService, _state);
  const ownerId = useSelector(gameService, _ownerId);
  const dropper = useSelector(gameService, _visitorState);
  const dropperId = useSelector(gameService, _visitorId);
  const hasBin = useSelector(gameService, _hasBin);
  // Shares the bin's request, so it doesn't fetch twice
  const { data } = useCommunityBin({ enabled: hasBin });

  if (!data || !dropper || !dropperId) return null;

  const error = getDropError({
    owner,
    ownerId,
    slots: data.slots,
    dropper,
    dropperId,
    bin: data.bin,
    now,
  });

  if (error) return null;

  return (
    <div className="flex items-center gap-2 -ml-1 -mt-1">
      <SmallBox image={ITEM_DETAILS["Community Bin"].image} />
      <p className="flex-1 text-xs sm:text-sm">
        {t("visitorGuide.communityBin")}
      </p>
    </div>
  );
};
