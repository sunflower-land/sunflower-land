import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import { useSurfaceNavigate } from "lib/utils/hooks/useSurfaceNavigate";
import Decimal from "decimal.js-light";

import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { Button } from "components/ui/Button";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import type {
  HomeExpansionTier,
  InventoryItemName,
} from "features/game/types/game";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";
import {
  getHomeExpansionTileGain,
  nextHomeExpansionTier,
} from "features/game/expansion/placeable/lib/interiorLayouts";
import { Label } from "components/ui/Label";
import { playActionSound } from "lib/utils/actionSounds";
import { HOME_EXPANSION_UPGRADE_REQUIREMENTS } from "../lib/upgradeRequirements";
import { getKeys } from "lib/object";
import upgradeImage from "assets/icons/upgrade_disc.png";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { RequirementLabel } from "components/ui/RequirementsLabel";

const _island = (state: MachineState) => state.context.state.island;
const _expansion = (state: MachineState) =>
  state.context.state.interior.expansion;
const _coins = (state: MachineState) => state.context.state.coins;
const _inventory = (state: MachineState) => state.context.state.inventory;
const _hasInteriorAccess = (state: MachineState) =>
  !!state.context.state.settings.interiorsEnabled;

/**
 * Flat "Upgrade" button + cost-confirmation modal — meant to be wrapped in
 * a MapPlacement by the caller so it sits on the gameboard at a chosen tile
 * (see UPGRADE_BUTTON_TILE in Interior.tsx / LevelOne.tsx).
 *
 * Self-hides when the `interiors` experiment is off, when the player hasn't
 * reached volcano yet (home expansions unlock at volcano and carry forward
 * through every later ascension island), and when the expansion is already
 * maxed at level-one-full.
 *
 * Clicking opens a small panel showing the next tier's coin + inventory cost
 * and a confirm button. Confirm dispatches the `interior.upgrade` event; on
 * the first upgrade the player is auto-navigated to /level_one.
 */
export const UpgradeButton: React.FC = () => {
  const { gameService } = useContext(Context);
  const navigate = useSurfaceNavigate();

  const island = useSelector(gameService, _island);
  const expansion = useSelector(gameService, _expansion);
  const coins = useSelector(gameService, _coins);
  const inventory = useSelector(gameService, _inventory);
  const hasAccess = useSelector(gameService, _hasInteriorAccess);

  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hide for non-beta players.
  if (!hasAccess) return null;
  // Home expansions unlock at volcano and stay available on every island
  // reached after it (swamp, spooky, etc. — see ISLAND_EXPANSIONS ordering).
  if (!hasRequiredIslandExpansion(island.type, "volcano")) return null;

  const targetTier: HomeExpansionTier | null = expansion
    ? nextHomeExpansionTier(expansion)
    : "level-one-start";

  // Already maxed — no more upgrades available.
  if (!targetTier) return null;

  const cost = HOME_EXPANSION_UPGRADE_REQUIREMENTS[targetTier];

  const hasCoins = coins >= cost.coins;
  const inventoryCheck: Array<{
    name: InventoryItemName;
    required: Decimal;
    owned: Decimal;
  }> = getKeys(cost.inventory).map((name) => ({
    name,
    required: cost.inventory[name] ?? new Decimal(0),
    owned: inventory[name] ?? new Decimal(0),
  }));
  const hasInventory = inventoryCheck.every((c) => c.owned.gte(c.required));
  const canAfford = hasCoins && hasInventory;

  // First upgrade unlocks a new floor; subsequent upgrades unlock new rooms
  // on the same floor.
  const upgradeCopy = expansion ? "Unlock new room" : "Unlock new floor";

  // Tiers are additive, so this is the extra floor space they're buying.
  const newSquares = getHomeExpansionTileGain(targetTier, expansion);

  const onConfirm = () => {
    setError(null);
    const wasFirstUpgrade = !expansion;
    try {
      gameService.send({ type: "interior.upgrade" });
      playActionSound("upgrade");
      setOpen(false);
      // On the very first upgrade, drop the player into the new floor.
      if (wasFirstUpgrade) {
        navigate("/level_one");
      }
    } catch (e) {
      playActionSound("refuse");
      setError(e instanceof Error ? e.message : "Upgrade failed");
    }
  };

  return (
    <>
      <img
        src={upgradeImage}
        onClick={() => setOpen(true)}
        className="cursor-pointer"
        style={{ width: `${PIXEL_SCALE * 20}px` }}
      />
      <Modal show={open} onHide={() => setOpen(false)}>
        <CloseButtonPanel onClose={() => setOpen(false)} title="Upgrade home">
          <div className="p-2 flex flex-col gap-3 mb-1">
            <div className="flex flex-col gap-2">
              <p className="text-sm">{upgradeCopy}</p>
              <Label type="success">
                {`+${newSquares} new square${newSquares === 1 ? "" : "s"}`}
              </Label>
            </div>
            <div className="flex flex-col gap-1">
              <RequirementLabel
                type="coins"
                balance={coins}
                showLabel
                requirement={cost.coins}
              />
              {inventoryCheck.map((c) => (
                <RequirementLabel
                  key={c.name}
                  type="item"
                  item={c.name}
                  balance={c.owned}
                  showLabel
                  requirement={c.required}
                />
              ))}
            </div>
            {error && <div className="text-red-500 text-sm">{error}</div>}
          </div>
          <Button disabled={!canAfford} onClick={onConfirm}>
            {canAfford ? "Confirm" : "Not enough resources"}
          </Button>
        </CloseButtonPanel>
      </Modal>
    </>
  );
};
