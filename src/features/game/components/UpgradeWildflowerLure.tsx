import React, { useContext } from "react";
import { useSelector } from "@xstate/react";

import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Modal } from "components/ui/Modal";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { Context } from "../GameProvider";
import type { MachineState } from "../lib/gameMachine";
import type { PlaceableLocation } from "../types/collectibles";
import type { FlowerName } from "../types/flowers";
import { ITEM_DETAILS, getTranslatedItemName } from "../types/images";
import { COLLECTIBLE_BUFF_LABELS } from "../types/collectibleItemBuffs";
import { getLureTier, type LureTier } from "../types/weatherItems";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import {
  useWeatherItemPick,
  WeatherItemChoice,
  WeatherItemRequirements,
} from "../expansion/components/temperateSeason/WeatherItemRecipe";
import { CloseButtonPanel } from "./CloseablePanel";
import { playActionSound } from "lib/utils/actionSounds";

type Props = {
  show: boolean;
  onHide: () => void;
  id: string;
  location: PlaceableLocation;
  /** The placed Lure's ready or active status. */
  status: React.ReactNode;
};

const _game = (state: MachineState) => state.context.state;

/** Swap a placed Wildflower Lure's flower for one of a higher tier. */
export const UpgradeWildflowerLure: React.FC<Props> = ({
  show,
  onHide,
  ...lure
}) => (
  <Modal show={show} onHide={onHide}>
    <CloseButtonPanel onClose={onHide} container={OuterPanel}>
      {show && <UpgradeWildflowerLureContent {...lure} onUpgraded={onHide} />}
    </CloseButtonPanel>
  </Modal>
);

const UpgradeWildflowerLureContent: React.FC<
  Omit<Props, "show" | "onHide"> & { onUpgraded: () => void }
> = ({ id, location, status, onUpgraded }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const game = useSelector(gameService, _game);
  // Only higher tiers are offered: a Lure can't be downgraded.
  const minLureTier = (getLureTier(game) + 1) as LureTier;
  const pick = useWeatherItemPick(game, "Wildflower Lure", minLureTier);

  const upgrade = () => {
    if (!pick.ingredient) return;

    gameService.send({
      type: "wildflowerLure.upgraded",
      id,
      location,
      flower: pick.ingredient as FlowerName,
    });
    playActionSound("upgrade");
    onUpgraded();
  };

  return (
    <>
      <InnerPanel className="mb-1">
        <div className="flex flex-col gap-1 p-1">
          <Label
            type="default"
            className="text-xs"
            icon={ITEM_DETAILS["Wildflower Lure"].image}
          >
            {getTranslatedItemName("Wildflower Lure")}
          </Label>
          {status}
          {COLLECTIBLE_BUFF_LABELS["Wildflower Lure"]?.(game).map((label) => (
            <Label
              key={label.shortDescription}
              type={label.labelType}
              className="text-xs"
              icon={label.boostTypeIcon}
              secondaryIcon={label.boostedItemIcon}
            >
              {label.shortDescription}
            </Label>
          ))}
          <p className="text-xs">{t("weatherItem.lureUpgrade.message")}</p>
        </div>
      </InnerPanel>
      <InnerPanel className="mb-1">
        <WeatherItemChoice
          game={game}
          item="Wildflower Lure"
          pick={pick}
          showLureBonus
          minLureTier={minLureTier}
        />
      </InnerPanel>
      <InnerPanel className="mb-1">
        <Label type="default" className="text-xs mb-2 ml-1">
          {t("requirements")}
        </Label>
        <WeatherItemRequirements
          game={game}
          ingredients={pick.ingredient ? { [pick.ingredient]: 1 } : {}}
        />
      </InnerPanel>
      <Button disabled={!pick.ingredient} onClick={upgrade}>
        {t("upgrade")}
      </Button>
    </>
  );
};
