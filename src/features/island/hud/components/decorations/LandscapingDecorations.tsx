import { useSelector } from "@xstate/react";
import { Box } from "components/ui/Box";
import { Button } from "components/ui/Button";
import { CraftingRequirements } from "components/ui/layouts/CraftingRequirements";
import { SplitScreenView } from "components/ui/SplitScreenView";
import {
  LANDSCAPING_DECORATIONS,
  type Decoration,
} from "features/game/types/decorations";
import { ITEM_DETAILS } from "features/game/types/images";
import { getKeys } from "lib/object";
import { gameAnalytics } from "lib/gameAnalytics";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import React, { useContext, useState } from "react";
import { Context } from "features/game/GameProvider";
import { ITEM_ICONS } from "../inventory/Chest";
import type { MachineInterpreter } from "features/game/expansion/placeable/landscapingMachine";
import { getCurrentBiome } from "features/island/biomes/biomes";
import { Label } from "components/ui/Label";
import { hasFeatureAccess } from "lib/flags";
import {
  PAINT_PRICES,
  PAINTS,
  type PaintName,
} from "features/game/types/paint";

interface Props {
  onClose: () => void;
}

export const LandscapingDecorations: React.FC<Props> = ({ onClose }) => {
  const { t } = useAppTranslation();
  const [selected, setSelected] = useState<Decoration>(
    Object.values(LANDSCAPING_DECORATIONS)[0],
  );

  const { gameService } = useContext(Context);
  const state = useSelector(gameService, (state) => state.context.state);
  const inventory = useSelector(
    gameService,
    (state) => state.context.state.inventory,
  );
  const coins = useSelector(gameService, (state) => state.context.state.coins);
  // Paint is bought straight into the inventory, so the shop stays open.
  const [selectedPaint, setSelectedPaint] = useState<PaintName | null>(null);
  const canBuyPaint = hasFeatureAccess(state, "PAINT");

  const price = selectedPaint
    ? PAINT_PRICES[selectedPaint].coins
    : (selected.coins ?? 0);
  const ingredients = selectedPaint
    ? PAINT_PRICES[selectedPaint].ingredients
    : selected.ingredients;

  const landscapingMachine = gameService.getSnapshot().children
    .landscaping as MachineInterpreter;

  const buy = () => {
    if (selectedPaint) {
      gameService.send({ type: "paint.bought", name: selectedPaint });
      return;
    }

    landscapingMachine.send({
      type: "SELECT",
      action: "decoration.bought",
      placeable: { id: "temp", name: selected.name },
      requirements: { coins: price, ingredients: selected.ingredients },
      multiple: true,
    });

    if (selected.ingredients["Gem"]) {
      gameAnalytics.trackSink({
        currency: "Gem",
        amount: selected.ingredients["Gem"].toNumber() ?? 1,
        item: selected.name,
        type: "Collectible",
      });
    }

    onClose();
  };

  const lessFunds = () => {
    if (!price) return false;

    return coins < price;
  };

  const lessIngredients = () =>
    getKeys(ingredients).some((name) =>
      ingredients[name]?.greaterThan(inventory[name] || 0),
    );

  const biome = getCurrentBiome(state.island);

  return (
    <SplitScreenView
      panel={
        <CraftingRequirements
          gameState={state}
          details={{ item: selectedPaint ?? selected.name }}
          requirements={{ resources: ingredients, coins: price }}
          actionView={
            <Button disabled={lessFunds() || lessIngredients()} onClick={buy}>
              {t("buy")}
            </Button>
          }
        />
      }
      content={
        <>
          <div className="flex flex-col gap-2">
            <div>
              <div>
                <Label type="default">{t("decorations")}</Label>
              </div>
              <div className="flex flex-wrap">
                {getKeys(LANDSCAPING_DECORATIONS).map((name) => (
                  <Box
                    isSelected={!selectedPaint && selected.name === name}
                    key={name}
                    onClick={() => {
                      setSelectedPaint(null);
                      setSelected(LANDSCAPING_DECORATIONS[name]);
                    }}
                    image={
                      ITEM_ICONS(state.season.season, biome)[name] ??
                      ITEM_DETAILS[name].image
                    }
                  />
                ))}
              </div>
            </div>
            {canBuyPaint && (
              <div>
                <div>
                  <Label type="default">{t("landscape.paint")}</Label>
                </div>
                <div className="flex flex-wrap">
                  {getKeys(PAINTS).map((name) => (
                    <Box
                      isSelected={selectedPaint === name}
                      key={name}
                      count={inventory[name]}
                      onClick={() => setSelectedPaint(name)}
                      image={ITEM_DETAILS[name].image}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      }
    />
  );
};
