import React, { useContext, useState } from "react";
import { Modal } from "components/ui/Modal";

import { EXPANSION_ORIGINS, LAND_SIZE } from "../lib/constants";
import { type Coordinates, MapPlacement } from "./MapPlacement";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { Pontoon } from "./Pontoon";

import { Context } from "features/game/GameProvider";
import { SUNNYSIDE } from "assets/sunnyside";

import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { useSelector } from "@xstate/react";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import Decimal from "decimal.js-light";
import { getKeys } from "lib/object";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import { Label } from "components/ui/Label";
import { NPC_WEARABLES } from "lib/npcs";
import { craftingRequirementsMet } from "features/game/lib/craftingRequirement";
import classNames from "classnames";
import type {
  ExpansionRequirements as IExpansionRequirements,
  GameState,
  Inventory,
  Bumpkin,
} from "features/game/types/game";
import { expansionRequirements } from "features/game/events/landExpansion/expandLand";
import { translate } from "lib/i18n/translate";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { ExpansionRequirements } from "components/ui/layouts/ExpansionRequirements";
import confetti from "canvas-confetti";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import { useVisiting } from "lib/utils/visitUtils";
import { useNow } from "lib/utils/hooks/useNow";
import { useExpansionCoinCostWithVip } from "lib/utils/hooks/useVipAccess";
import { getTutorialNudge } from "features/island/lib/tutorialNudge";
import { OuterPanel } from "components/ui/Panel";
import type { MachineState } from "features/game/lib/gameMachine";

const _gameMachineState = (state: MachineState) => state;

interface ExpandIconProps {
  onOpen: () => void;
  requirements: IExpansionRequirements;
  position: Coordinates;
  isLocked: boolean;
  canExpand: boolean;
  showHelper: boolean;
  inventory: Inventory;
  coins: number;
  /** When set (e.g. VIP discount), used for coin requirement display and check instead of requirements.coins */
  effectiveCoinCost?: number;
}
export const ExpandIcon: React.FC<ExpandIconProps> = ({
  onOpen,
  requirements,
  position,
  isLocked,
  canExpand,
  showHelper,
  inventory,
  coins,
  effectiveCoinCost,
}) => {
  const showRequirements = inventory["Basic Land"]?.lte(5);
  const coinRequirement = effectiveCoinCost ?? requirements.coins ?? 0;

  const { t } = useAppTranslation();
  return (
    <>
      <MapPlacement
        x={position.x - LAND_SIZE / 2}
        y={position.y + LAND_SIZE / 2}
        height={LAND_SIZE}
        width={LAND_SIZE}
      >
        <div className="w-full h-full flex flex-col items-center justify-center opacity-100">
          <img
            src={SUNNYSIDE.icons.expand}
            width={18 * PIXEL_SCALE}
            className={classNames(
              `relative cursor-pointer hover:img-highlight`,
              {
                "animate-pulsate": showHelper,
              },
            )}
            onClick={() => {
              onOpen();
            }}
          />
          {showRequirements && (
            <>
              <div className="flex mt-2 flex-wrap justify-center px-4 items-center">
                {!!requirements.coins && (
                  <div className="mr-3 flex items-center mb-1" key={"coins"}>
                    <RequirementLabel
                      type="coins"
                      requirement={coinRequirement}
                      balance={coins}
                    />
                    {coins >= coinRequirement && (
                      <img
                        src={SUNNYSIDE.icons.confirm}
                        className="h-4 ml-0.5"
                      />
                    )}
                  </div>
                )}
                {getKeys(requirements.resources ?? {})
                  .filter((name) => name !== "Gem")
                  .map((name) => (
                    <div className="mr-3 flex items-center mb-1" key={name}>
                      <RequirementLabel
                        type="item"
                        item={name}
                        requirement={
                          new Decimal(requirements.resources[name] ?? 0)
                        }
                        balance={inventory[name] ?? new Decimal(0)}
                        textColor={"white"}
                      />
                      {inventory[name]?.gte(
                        requirements.resources[name] ?? 0,
                      ) && (
                        <img
                          src={SUNNYSIDE.icons.confirm}
                          className="h-4 ml-0.5"
                        />
                      )}
                    </div>
                  ))}
              </div>
              {isLocked && (
                <Label
                  type="default"
                  icon={SUNNYSIDE.icons.lock}
                  className="mt-2"
                >
                  {t("lvl")} {requirements.bumpkinLevel.level}
                </Label>
              )}
            </>
          )}
          {!showRequirements && (
            <>
              {canExpand ? (
                <Label
                  type="default"
                  icon={SUNNYSIDE.icons.confirm}
                  className="mt-2"
                >
                  {t("expand")}
                </Label>
              ) : (
                <Label
                  type="default"
                  icon={SUNNYSIDE.icons.cancel}
                  className="mt-2"
                >
                  {t("expand")}
                </Label>
              )}
            </>
          )}
        </div>
      </MapPlacement>
    </>
  );
};

export const ExpansionBuilding: React.FC<{
  state: GameState;
  onReveal: () => void;
}> = ({ state, onReveal }) => {
  const now = useNow({
    live: true,
    autoEndAt: state.expansionConstruction?.readyAt,
  });
  // Land is still being built
  if (state.expansionConstruction) {
    const origin =
      EXPANSION_ORIGINS[state.inventory["Basic Land"]?.toNumber() ?? 3];

    // Being Built
    if (state.expansionConstruction.readyAt > now) {
      return (
        <MapPlacement
          x={origin.x - LAND_SIZE / 2}
          y={origin.y + LAND_SIZE / 2}
          height={LAND_SIZE}
          width={LAND_SIZE}
        >
          <Pontoon expansion={state.expansionConstruction} />
        </MapPlacement>
      );
    }

    // Ready
    return (
      <MapPlacement
        x={origin.x - LAND_SIZE / 2}
        y={origin.y + LAND_SIZE / 2}
        height={LAND_SIZE}
        width={LAND_SIZE}
      >
        <img
          src={SUNNYSIDE.land.landComplete}
          className="absolute cursor-pointer hover:img-highlight"
          onClick={onReveal}
          style={{
            width: `${PIXEL_SCALE * 66}px`,
            left: `${PIXEL_SCALE * 18}px`,
            bottom: `${PIXEL_SCALE * 12}px`,
          }}
        />
        <div
          className="absolute pointer-events-none animate-pulsate"
          style={{
            width: `${PIXEL_SCALE * 20}px`,
            left: `${PIXEL_SCALE * 42}px`,
            bottom: `${PIXEL_SCALE * 36}px`,
          }}
        >
          <img src={SUNNYSIDE.icons.disc} className="w-full" />
          <img
            src={SUNNYSIDE.icons.confirm}
            className="absolute"
            style={{
              width: `${PIXEL_SCALE * 12}px`,
              left: `${PIXEL_SCALE * 4}px`,
              bottom: `${PIXEL_SCALE * 5}px`,
            }}
          />
        </div>
      </MapPlacement>
    );
  }

  return null;
};
/**
 * The next piece of land to expand into
 */
export const UpcomingExpansion: React.FC = () => {
  const { gameService, showAnimations } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);
  const { isVisiting } = useVisiting();
  const [showBumpkinModal, setShowBumpkinModal] = useState(false);

  const { openModal } = useContext(ModalContext);

  const state = gameState.context.state;
  const now = useNow();
  const { requirements, baseTimeSeconds, timeBoostsUsed } =
    expansionRequirements({ game: state, now });

  const expansions =
    (gameState.context.state.inventory["Basic Land"]?.toNumber() ?? 3) + 1;

  const onReveal = () => {
    gameService.send({ type: "land.revealed" });
    gameService.send({ type: "SAVE" });

    if (showAnimations) confetti();

    if (expansions === 4) {
      openModal("BETTY");
    }

    if (expansions === 5) {
      openModal("FIREPIT_RHUBARB");
    }
  };

  const nextPosition =
    EXPANSION_ORIGINS[state.inventory["Basic Land"]?.toNumber() ?? 0];

  // Compare the player's standing against the (ascension, level) requirement —
  // matching the `expandLand` gate.
  const ascensionLevel = state.island.ascensionLevel ?? 0;
  const playerLevel = getAscensionLevel({
    experience: state.bumpkin.experience ?? 0,
    ascensionLevel,
  });
  const isLocked = requirements
    ? !meetsLevelRequirement(playerLevel, requirements.bumpkinLevel)
    : false;

  const effectiveCoinCost = useExpansionCoinCostWithVip({
    coins: requirements?.coins,
    game: state,
  });
  const requirementsWithVipCoins = requirements
    ? { ...requirements, coins: effectiveCoinCost }
    : requirements;
  const canExpand = craftingRequirementsMet(state, requirementsWithVipCoins);

  // The post-delivery expand-land nudge pulses even before the coins check
  // passes - the requirement labels underneath show what is still missing.
  const showHelper =
    (canExpand &&
      (state.farmActivity["Tree Chopped"] ?? 0) >= 3 &&
      // Pulsate through the tutorial expansions (up to the stretch one)
      (state.inventory["Basic Land"]?.lte(6) ?? false)) ||
    getTutorialNudge(state) === "expand-land";

  const islandType = state.island.type;
  const maxExpanded =
    islandType === "basic"
      ? expansions > 9
      : islandType === "spring"
        ? expansions > 16
        : null;

  return (
    <div className={isVisiting ? "pointer-events-none" : ""}>
      {state.expansionConstruction && (
        <ExpansionBuilding state={state} onReveal={onReveal} />
      )}

      {!state.expansionConstruction && requirements && !maxExpanded && (
        <ExpandIcon
          canExpand={canExpand}
          inventory={state.inventory}
          isLocked={isLocked}
          onOpen={() => setShowBumpkinModal(true)}
          position={nextPosition}
          requirements={requirements as IExpansionRequirements}
          showHelper={showHelper ?? false}
          coins={state.coins}
          effectiveCoinCost={effectiveCoinCost}
        />
      )}

      <Modal show={showBumpkinModal} onHide={() => setShowBumpkinModal(false)}>
        <CloseButtonPanel
          bumpkinParts={NPC_WEARABLES.grimbly}
          onClose={() => setShowBumpkinModal(false)}
          container={OuterPanel}
        >
          <ExpansionRequirements
            state={state}
            inventory={state.inventory}
            coins={state.coins}
            bumpkin={state.bumpkin as Bumpkin}
            details={{
              description: translate("landscape.expansion.one"),
            }}
            onClose={() => setShowBumpkinModal(false)}
            requirements={requirements as IExpansionRequirements}
            baseTimeSeconds={baseTimeSeconds}
            timeBoostsUsed={timeBoostsUsed}
          />
        </CloseButtonPanel>
      </Modal>
    </div>
  );
};
