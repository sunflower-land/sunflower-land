import { useSelector } from "@xstate/react";
import { Box } from "components/ui/Box";
import { Button } from "components/ui/Button";
import { CraftingRequirements } from "components/ui/layouts/CraftingRequirements";
import { SplitScreenView } from "components/ui/SplitScreenView";
import { ITEM_DETAILS } from "features/game/types/images";
import { getKeys } from "lib/object";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import React, { useContext, useState } from "react";
import { playActionSound } from "lib/utils/actionSounds";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  PAINT_PRICES,
  PAINTS,
  type PaintName,
} from "features/game/types/paint";

const _state = (state: MachineState) => state.context.state;

interface Props {
  onBought: () => void;
}

export const BuyPaint: React.FC<Props> = ({ onBought }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  // Paint is bought straight into the inventory, so the shop stays open.
  const [selected, setSelected] = useState<PaintName>(getKeys(PAINTS)[0]);

  const { coins: price, ingredients } = PAINT_PRICES[selected];

  const lessFunds = !!price && state.coins < price;
  const lessIngredients = getKeys(ingredients).some((name) =>
    ingredients[name]?.greaterThan(state.inventory[name] || 0),
  );

  const buy = () => {
    gameService.send({ type: "paint.bought", name: selected });
    playActionSound("buy");
    onBought();
  };

  return (
    <SplitScreenView
      panel={
        <CraftingRequirements
          gameState={state}
          details={{ item: selected }}
          requirements={{ resources: ingredients, coins: price }}
          actionView={
            <Button disabled={lessFunds || lessIngredients} onClick={buy}>
              {t("buy")}
            </Button>
          }
        />
      }
      content={
        <div className="flex flex-wrap">
          {getKeys(PAINTS).map((name) => (
            <Box
              isSelected={selected === name}
              key={name}
              count={state.inventory[name]}
              onClick={() => setSelected(name)}
              image={ITEM_DETAILS[name].image}
            />
          ))}
        </div>
      }
    />
  );
};
