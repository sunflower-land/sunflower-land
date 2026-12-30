import { SUNNYSIDE } from "assets/sunnyside";
import { IngredientsPopover } from "components/ui/IngredientsPopover";
import { Modal } from "components/ui/Modal";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import Decimal from "decimal.js-light";
import React, { useContext, useState } from "react";
import { getKeys } from "lib/object";
import { Label } from "components/ui/Label";
import { Button } from "components/ui/Button";
import type { PetShrineName } from "../types/pets";
import { Context } from "../GameProvider";
import type { PlaceableLocation } from "../types/collectibles";
import type { MachineState } from "../lib/gameMachine";
import { useSelector } from "@xstate/react";
import { PET_SHOP_ITEMS } from "../types/petShop";
import type { GameState, Inventory } from "../types/game";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { COLLECTIBLE_BUFF_LABELS } from "../types/collectibleItemBuffs";
import { EXPIRY_COOLDOWNS } from "../lib/collectibleBuilt";
import { secondsToString } from "lib/utils/time";
import { useNow } from "lib/utils/hooks/useNow";
import { hasShrinesToBulkRenew } from "../lib/bulkShrines";
import { CloseButtonPanel } from "./CloseablePanel";
import { playActionSound } from "lib/utils/actionSounds";

type Props = {
  show: boolean;
  onHide: () => void;
  name: PetShrineName | "Obsidian Shrine";
  id: string;
  location: PlaceableLocation;
  /** Opens the bulk modal, offered when other shrines can be topped up too. */
  onBulkRenew?: () => void;
};

const _inventory = (state: MachineState) => state.context.state.inventory;
const _coinBalance = (state: MachineState) => state.context.state.coins;
const _gameState = (state: MachineState) => state.context.state;

export const RenewPetShrine: React.FC<Props> = ({
  show,
  onHide,
  name,
  id,
  location,
  onBulkRenew,
}) => {
  const { gameService } = useContext(Context);

  const inventory = useSelector(gameService, _inventory);
  const coinBalance = useSelector(gameService, _coinBalance);
  const gameState = useSelector(gameService, _gameState);

  const handleRenew = () => {
    gameService.send({ type: "petShrine.renewed", name, location, id });
    playActionSound("confirm");
  };

  return (
    <Modal show={show} onHide={onHide}>
      <CloseButtonPanel onClose={onHide} container={OuterPanel}>
        <RenewPetShrineContent
          handleRenew={handleRenew}
          name={name}
          inventory={inventory}
          coinBalance={coinBalance}
          gameState={gameState}
          onBulkRenew={onBulkRenew}
        />
      </CloseButtonPanel>
    </Modal>
  );
};

const RenewPetShrineContent: React.FC<{
  handleRenew: () => void;
  name: PetShrineName | "Obsidian Shrine";
  inventory: Inventory;
  coinBalance: number;
  gameState: GameState;
  onBulkRenew?: () => void;
}> = ({
  handleRenew,
  name,
  inventory,
  coinBalance,
  gameState,
  onBulkRenew,
}) => {
  const { t } = useAppTranslation();
  const now = useNow({ live: true });
  const [showIngredients, setShowIngredients] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);

  const petShrineCost = PET_SHOP_ITEMS[name];

  const requirements = petShrineCost.ingredients;
  const coinCost = petShrineCost.coins ?? 0;

  const canRenew = () => {
    if (coinBalance < coinCost) return false;

    const hasIngredients = getKeys(requirements).every((itemName) => {
      const hasAmount =
        inventory[itemName]?.gte(requirements[itemName] ?? new Decimal(0)) ??
        false;

      return hasAmount;
    });

    return hasIngredients;
  };

  const isRenewable = canRenew();

  const shrineBoostLabel = COLLECTIBLE_BUFF_LABELS[name]?.(gameState);

  const shrineCooldown = EXPIRY_COOLDOWNS[name];

  return (
    <>
      <InnerPanel className="flex flex-col gap-2 mb-1">
        {showConfirmation && (
          <>
            <Label type="warning">{t("confirm.renew")}</Label>
            <p className="text-xs">{t("confirm.renew.message", { name })}</p>
          </>
        )}
        {!showConfirmation && (
          <>
            <Label type="danger" icon={SUNNYSIDE.icons.stopwatch}>
              {t("shrine.expired", { name })}
            </Label>
            <p className="text-xs">{t("renew.expired.message", { name })}</p>
          </>
        )}
        {shrineBoostLabel && (
          <div className="flex flex-wrap gap-2">
            {shrineBoostLabel.map(
              ({
                labelType,
                boostTypeIcon,
                boostedItemIcon,
                shortDescription,
              }) => {
                return (
                  <Label
                    key={`${shortDescription}-${labelType}-${boostTypeIcon}-${boostedItemIcon}`}
                    type={labelType}
                    icon={boostTypeIcon}
                    secondaryIcon={boostedItemIcon}
                  >
                    {shortDescription}
                  </Label>
                );
              },
            )}
          </div>
        )}
        <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
          {t("shrine.expiryLabel", {
            time: secondsToString(shrineCooldown / 1000, { length: "short" }),
          })}
        </Label>
        <div
          className="flex flex-wrap p-2 gap-2 cursor-pointer"
          onClick={() => setShowIngredients(!showIngredients)}
        >
          <IngredientsPopover
            show={showIngredients}
            ingredients={getKeys(requirements)}
            onClick={() => setShowIngredients(false)}
          />
          {coinCost > 0 && (
            <RequirementLabel
              type="coins"
              balance={coinBalance}
              requirement={coinCost}
            />
          )}
          {getKeys(requirements).map((itemName) => {
            return (
              <RequirementLabel
                key={itemName}
                type="item"
                item={itemName}
                balance={inventory[itemName] ?? new Decimal(0)}
                requirement={requirements[itemName] ?? new Decimal(0)}
              />
            );
          })}
        </div>
      </InnerPanel>
      {showConfirmation && (
        <div className="flex justify-between gap-1">
          <Button onClick={() => setShowConfirmation(false)}>
            {t("cancel")}
          </Button>
          <Button onClick={handleRenew}>{t("renew")}</Button>
        </div>
      )}
      {!showConfirmation && (
        <div className="flex justify-between gap-1">
          {onBulkRenew && hasShrinesToBulkRenew(gameState, now) && (
            <Button onClick={onBulkRenew}>{t("bulkShrines.button")}</Button>
          )}
          <Button
            onClick={() => setShowConfirmation(true)}
            disabled={!isRenewable}
          >
            {t("renew")}
          </Button>
        </div>
      )}
    </>
  );
};
