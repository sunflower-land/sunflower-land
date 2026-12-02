import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import classNames from "classnames";
import { ConfirmationModal } from "components/ui/ConfirmationModal";
import { Label } from "components/ui/Label";
import { Modal } from "components/ui/Modal";
import { ProgressBar } from "components/ui/ProgressBar";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { SUNNYSIDE } from "assets/sunnyside";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import { GRID_WIDTH_PX, PIXEL_SCALE } from "features/game/lib/constants";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  type BuddySlot,
  BUDDY_REQUIRED_LEVEL,
  BUDDY_SLOTS,
  canHaveBuddies,
  canSendBuddyRequest,
  getBuddySlot,
  getFreeBuddySlot,
  isBuddyRequestExpired,
  isBuddySlotLocked,
} from "features/game/types/buddies";
import {
  GARDEN_GROW_MS,
  GARDEN_PLANT_COST,
  GARDEN_PLOT_INDEXES,
  type CommunityHarvestTier,
  type GardenPlot,
  getClaimError,
  getCompost,
  getGardenColumn,
  getPlantError,
  isGardenPlotReady,
} from "features/game/types/communityGarden";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import { type GrowthStage, Soil } from "features/island/plots/components/Soil";
import { discoveryModalManager } from "features/social/lib/discoveryModalManager";
import { useBuddies } from "features/social/hooks/useBuddies";
import { useCommunityGarden } from "features/social/hooks/useCommunityGarden";
import type { CommunityGardenData } from "features/social/actions/buddyData";
import { hasFeatureAccess } from "lib/flags";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { useSound } from "lib/utils/hooks/useSound";
import { useVisiting } from "lib/utils/visitUtils";
import type { CollectibleProps } from "../../Collectible";
import { CompostBinModal } from "./CompostBinModal";

const _island = (state: MachineState) => state.context.state.island;
const _farmId = (state: MachineState) => state.context.farmId;
const _username = (state: MachineState) =>
  state.context.state.username ?? `#${state.context.farmId}`;
const _ownerHasAccess = (state: MachineState) =>
  hasFeatureAccess(state.context.state, "BUDDIES");
const _state = (state: MachineState) => state.context.state;
const _visitorState = (state: MachineState) => state.context.visitorState;
const _visitorId = (state: MachineState) => state.context.visitorId;

const TIERS: CommunityHarvestTier[] = [1, 2, 3];

function getStage(plot: GardenPlot, now: number): GrowthStage {
  const progress = (now - plot.plantedAt) / GARDEN_GROW_MS;

  if (progress >= 1) return "ready";
  if (progress >= 0.5) return "almost";
  if (progress >= 0.25) return "halfway";
  return "seedling";
}

const Plot: React.FC<{
  index: number;
  plot?: GardenPlot;
  now: number;
  showTimers: boolean;
  onClick?: () => void;
  children?: React.ReactNode;
}> = ({ index, plot, now, showTimers, onClick, children }) => {
  const { gameService } = useContext(Context);
  const island = useSelector(gameService, _island);
  const isGrowing = plot && !isGardenPlotReady(plot, now);

  return (
    <div
      className={classNames("absolute", {
        "cursor-pointer hover:img-highlight": onClick,
      })}
      style={{
        width: GRID_WIDTH_PX,
        height: GRID_WIDTH_PX,
        left: getGardenColumn(index) * GRID_WIDTH_PX,
        top: Math.floor(index / BUDDY_SLOTS.length) * GRID_WIDTH_PX,
      }}
      onClick={onClick}
    >
      {/* Stand-in art: an existing crop until the garden plant is drawn */}
      <Soil
        island={island}
        cropName={plot ? "Cabbage" : undefined}
        stage={plot ? getStage(plot, now) : undefined}
      />
      {children}
      {showTimers && isGrowing && (
        <div
          className="absolute pointer-events-none"
          style={{ top: PIXEL_SCALE * 9, width: PIXEL_SCALE * 16 }}
        >
          <ProgressBar
            percentage={((now - plot.plantedAt) / GARDEN_GROW_MS) * 100}
            seconds={(plot.plantedAt + GARDEN_GROW_MS - now) / 1000}
            type="progress"
            formatLength="short"
          />
        </div>
      )}
    </div>
  );
};

/** Who a column belongs to, above its two plots. */
const ColumnOwner: React.FC<{
  slot: BuddySlot;
  profile?: CommunityGardenData["profiles"][number];
}> = ({ slot, profile }) => {
  return (
    <div
      className="absolute flex justify-center pointer-events-none z-10"
      style={{
        width: GRID_WIDTH_PX,
        left: slot * GRID_WIDTH_PX,
        top: PIXEL_SCALE * -12,
      }}
    >
      {profile?.clothing ? (
        <NPCIcon parts={profile.clothing} width={PIXEL_SCALE * 10} />
      ) : (
        <span className="text-xxs text-white truncate">
          {profile?.username}
        </span>
      )}
    </div>
  );
};

type Dialog =
  | { type: "bin" }
  | { type: "addBuddy" }
  | { type: "locked" }
  | { type: "requestBuddy" }
  | { type: "plant"; index: number };

export const CommunityGarden: React.FC<CollectibleProps> = ({
  location,
  showTimers,
}) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const { isVisiting } = useVisiting();
  const { play: playHarvest } = useSound("harvest");

  const ownerId = useSelector(gameService, _farmId);
  const ownerName = useSelector(gameService, _username);
  const ownerHasAccess = useSelector(gameService, _ownerHasAccess);
  const { hasAccess, garden, harvest, harvestFailed, dismissHarvestError } =
    useCommunityGarden();

  const [dialog, setDialog] = useState<Dialog>();
  const now = useNow({ live: true });

  const close = () => setDialog(undefined);
  const plots = garden?.plots ?? {};
  const slots = garden?.slots ?? {};
  // Plots can only be reached on the land (see isCommunityGardenPlaced)
  const isInteractive =
    !!garden && hasAccess && ownerHasAccess && location === "farm";

  const onOwnerClick = (index: number) => {
    const plot = plots[index];
    const slot = getGardenColumn(index);

    if (plot) {
      if (!isGardenPlotReady(plot, now)) return undefined;

      return () => {
        playHarvest();
        harvest(index, now);
      };
    }

    if (slots[slot]?.farmId !== undefined) return undefined;

    const isLocked = isBuddySlotLocked({ slots, slot, now });

    return () => setDialog({ type: isLocked ? "locked" : "addBuddy" });
  };

  const onVisitorClick = (index: number) => {
    if (plots[index]) return undefined;

    const { visitorId } = gameService.getSnapshot().context;
    const slot = getGardenColumn(index);
    const mySlot = getBuddySlot({ slots, farmId: visitorId ?? 0 });

    if (mySlot === slot) return () => setDialog({ type: "plant", index });

    const isEmpty = slots[slot]?.farmId === undefined;

    if (mySlot === undefined && isEmpty) {
      return () => setDialog({ type: "requestBuddy" });
    }

    return undefined;
  };

  const compost = getCompost({ compost: garden?.compost, now });
  const hasReward = TIERS.some((tier) => !getClaimError({ compost, tier }));

  return (
    <>
      <div className="absolute w-full h-full">
        {GARDEN_PLOT_INDEXES.map((index) => {
          const slot = getGardenColumn(index);
          const isEmptyColumn = slots[slot]?.farmId === undefined;
          const onClick = isVisiting
            ? onVisitorClick(index)
            : onOwnerClick(index);

          return (
            <Plot
              key={index}
              index={index}
              plot={plots[index]}
              now={now}
              showTimers={showTimers}
              onClick={isInteractive ? onClick : undefined}
            >
              {isInteractive && isEmptyColumn && index === slot && (
                <img
                  src={
                    isBuddySlotLocked({ slots, slot, now })
                      ? SUNNYSIDE.icons.lock
                      : SUNNYSIDE.icons.plus
                  }
                  className="absolute pointer-events-none"
                  style={{
                    width: PIXEL_SCALE * 8,
                    left: PIXEL_SCALE * 4,
                    top: PIXEL_SCALE * 4,
                  }}
                  alt=""
                />
              )}
            </Plot>
          );
        })}

        {BUDDY_SLOTS.map((slot) => {
          const farmId = slots[slot]?.farmId;

          return farmId !== undefined ? (
            <ColumnOwner
              key={slot}
              slot={slot}
              profile={garden?.profiles[farmId]}
            />
          ) : null;
        })}

        {/* Stand-in art: the basic composter until the bin is drawn */}
        <div
          className={classNames("absolute bottom-0", {
            "cursor-pointer hover:img-highlight": isInteractive && !isVisiting,
          })}
          style={{ left: GRID_WIDTH_PX * 4, width: GRID_WIDTH_PX }}
          onClick={
            isInteractive && !isVisiting
              ? () => setDialog({ type: "bin" })
              : undefined
          }
        >
          <img
            src={
              hasReward
                ? SUNNYSIDE.building.basicReady
                : SUNNYSIDE.building.basicComposter
            }
            className="w-full"
            alt={t("communityGarden.compostBin")}
          />
        </div>
      </div>

      <Modal show={dialog?.type === "bin"} onHide={close}>
        {garden && <CompostBinModal garden={garden} onClose={close} />}
      </Modal>

      <ConfirmationModal
        show={dialog?.type === "addBuddy"}
        onHide={close}
        onCancel={close}
        messages={[t("communityGarden.addBuddy")]}
        confirmButtonLabel={t("buddies.find")}
        onConfirm={() => {
          close();
          discoveryModalManager.open("search");
        }}
      />

      <Modal show={harvestFailed} onHide={dismissHarvestError}>
        <CloseButtonPanel onClose={dismissHarvestError}>
          <div className="flex flex-col gap-2 p-1">
            <Label type="danger">{t("communityGarden.harvest.failed")}</Label>
            <p className="text-sm">
              {t("communityGarden.harvest.failed.description")}
            </p>
          </div>
        </CloseButtonPanel>
      </Modal>

      <Modal show={dialog?.type === "locked"} onHide={close}>
        <CloseButtonPanel title={t("buddies.lockedSlot")} onClose={close}>
          <p className="text-sm p-2">{t("communityGarden.lockedColumn")}</p>
        </CloseButtonPanel>
      </Modal>

      {dialog?.type === "requestBuddy" && (
        <RequestBuddyModal
          ownerId={ownerId}
          ownerName={ownerName}
          now={now}
          onClose={close}
        />
      )}

      {dialog?.type === "plant" && garden && (
        <PlantModal
          garden={garden}
          plotIndex={dialog.index}
          ownerName={ownerName}
          now={now}
          onClose={close}
        />
      )}
    </>
  );
};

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

const PlantModal: React.FC<{
  garden: CommunityGardenData;
  plotIndex: number;
  ownerName: string;
  now: number;
  onClose: () => void;
}> = ({ garden, plotIndex, ownerName, now, onClose }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const owner = useSelector(gameService, _state);
  const ownerId = useSelector(gameService, _farmId);
  const planter = useSelector(gameService, _visitorState);
  const planterId = useSelector(gameService, _visitorId);

  if (!planter || !planterId) return null;

  const error = getPlantError({
    ...garden,
    owner,
    ownerId,
    planter,
    planterId,
    plotIndex,
    now,
  });

  let reason: string | undefined;
  if (error === "Plot already planted today") {
    reason = t("communityGarden.plant.already");
  } else if (error === "Insufficient coins") {
    reason = t("communityGarden.plant.coins");
  }

  return (
    <ConfirmationModal
      show
      onHide={onClose}
      onCancel={onClose}
      disabled={!!error}
      messages={[
        t("communityGarden.plant.title", { name: ownerName }),
        reason ?? t("communityGarden.plant.description", { name: ownerName }),
      ]}
      bodyContent={
        <RequirementLabel
          type="coins"
          balance={planter.coins}
          requirement={GARDEN_PLANT_COST}
        />
      }
      confirmButtonLabel={t("communityGarden.plant.button")}
      onConfirm={() => {
        onClose();
        gameService.send("garden.planted", {
          effect: { type: "garden.planted", farmId: ownerId, plotIndex },
        });
      }}
    />
  );
};

/** Landscaping shows the garden without any of its interactions. */
export const CommunityGardenPreview: React.FC<CollectibleProps> = (props) => (
  <div className="absolute w-full h-full pointer-events-none">
    <CommunityGarden {...props} />
  </div>
);
