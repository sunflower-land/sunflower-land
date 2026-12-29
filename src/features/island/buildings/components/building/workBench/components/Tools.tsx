import React, {
  type SyntheticEvent,
  useContext,
  useMemo,
  useState,
} from "react";
import { useSelector } from "@xstate/react";
import Decimal from "decimal.js-light";

import { Box } from "components/ui/Box";
import { Button } from "components/ui/Button";
import { ConfirmationModal } from "components/ui/ConfirmationModal";
import { Context } from "features/game/GameProvider";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";

import {
  type WorkbenchToolName,
  WORKBENCH_TOOLS,
  LOVE_ANIMAL_TOOLS,
  type Tool,
} from "features/game/types/tools";
import { getKeys } from "lib/object";
import { SplitScreenView } from "components/ui/SplitScreenView";
import { CraftingRequirements } from "components/ui/layouts/CraftingRequirements";
import { makeBulkBuyTools } from "../../market/lib/makeBulkBuyAmount";
import { gameAnalytics } from "lib/gameAnalytics";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";

import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import type { IslandType, LoveAnimalItem } from "features/game/types/game";
import { getIslandName } from "features/game/types/game";
import {
  getFreeToolAmount,
  getToolPrice,
  getToolUnitPrice,
  getWorkbenchToolStock,
  isTutorialToolStockPhase,
} from "features/game/events/landExpansion/craftTool";
import { Restock } from "../../market/restock/Restock";
import { NPC_WEARABLES } from "lib/npcs";
import { formatNumber } from "lib/utils/formatNumber";
import { getObjectEntries } from "lib/object";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import {
  computeAffordableAmount,
  planToolPurchases,
} from "../lib/planToolPurchases";
import { ToolBatchBuyModal } from "./ToolBatchBuyModal";
import { needsFirstAxes, TUTORIAL_AXE_COUNT } from "../lib/onboarding";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { playActionSound } from "lib/utils/actionSounds";

const isLoveAnimalTool = (
  toolName: WorkbenchToolName | LoveAnimalItem,
): toolName is LoveAnimalItem => {
  return toolName in LOVE_ANIMAL_TOOLS;
};

export const Tools: React.FC = () => {
  const [selectedName, setSelectedName] = useState<
    WorkbenchToolName | LoveAnimalItem
  >("Axe");
  const [showBatchBuy, setShowBatchBuy] = useState(false);
  const [confirmCraftAllModal, showConfirmCraftAllModal] = useState(false);
  const { gameService, shortcutItem } = useContext(Context);

  const state = useSelector(gameService, (state) => state.context.state);
  const { openModal } = useContext(ModalContext);

  // Tutorial: point a brand new player at their first batch of free Axes.
  const isBuyingFirstAxes = needsFirstAxes(state);

  const selected = isLoveAnimalTool(selectedName)
    ? LOVE_ANIMAL_TOOLS[selectedName]
    : WORKBENCH_TOOLS[selectedName];

  const inventory = state.inventory;
  const price = getToolPrice(selected, 1, state);
  const freeAmount = isLoveAnimalTool(selectedName)
    ? 0
    : getFreeToolAmount(WORKBENCH_TOOLS[selectedName], state);

  const selectedIngredients = selected.ingredients(state.bumpkin.skills);

  const lessIngredients = (amount = 1) =>
    getObjectEntries(selectedIngredients).some(([name, ingredients]) =>
      ingredients?.mul(amount).greaterThan(inventory[name] || 0),
    );

  // Asks for the real total: with free tutorial Axes in the batch the cost is
  // not simply the price of one times the amount.
  const lessFunds = (amount = 1) =>
    state.coins < getToolPrice(selected, amount, state);

  // Whether the player is short on coins or ingredients for a single craft.
  const lacksRequirements = (toolName: WorkbenchToolName | LoveAnimalItem) => {
    const tool = isLoveAnimalTool(toolName)
      ? LOVE_ANIMAL_TOOLS[toolName]
      : WORKBENCH_TOOLS[toolName];
    const toolPrice = getToolPrice(tool, 1, state);
    const lessCoins = !!toolPrice && state.coins < toolPrice;
    const lessItems = getObjectEntries(
      tool.ingredients(state.bumpkin.skills),
    ).some(([name, amount]) => amount?.greaterThan(inventory[name] || 0));

    return lessCoins || lessItems;
  };

  const onToolClick = (toolName: WorkbenchToolName | LoveAnimalItem) => {
    setSelectedName(toolName);
    shortcutItem(toolName);
  };

  const craft = (event: SyntheticEvent | undefined, amount: number) => {
    event?.stopPropagation();
    const wasBuyingFirstAxes = needsFirstAxes(
      gameService.getSnapshot().context.state,
    );

    gameService.send({
      type: "tool.crafted",
      tool: selectedName,
      amount,
    });
    playActionSound("buy");
    const state = gameService.getSnapshot();

    if (
      selectedName === "Axe" &&
      state.context.state.farmActivity?.["Axe Crafted"] === amount
    ) {
      gameAnalytics.trackMilestone({
        event: "Tutorial:AxeCrafted:Completed",
      });
    }

    shortcutItem(selectedName);

    // Tutorial: Axes in hand, Pete sends the player to the trees.
    if (
      wasBuyingFirstAxes &&
      state.context.state.inventory.Axe?.greaterThanOrEqualTo(
        TUTORIAL_AXE_COUNT,
      )
    ) {
      openModal("PETE_CHOP");
    }
  };

  const craftAnimalTool = (event: SyntheticEvent, amount: number) => {
    event.stopPropagation();
    gameService.send({ type: "tool.crafted", tool: selectedName, amount });
    playActionSound("buy");
    shortcutItem(selectedName);
  };

  // Tutorial Axes don't draw from the daily stock, so the craftable amount
  // the UI works with comes from the free batch and the per-level paid
  // budget instead - the stored Axe stock is ignored during that phase.
  const stock = isLoveAnimalTool(selectedName)
    ? new Decimal(0)
    : getWorkbenchToolStock(selectedName, state);

  const bulkToolCraftAmount = makeBulkBuyTools(stock);
  const { t } = useAppTranslation();

  const maxAffordableAmount = () => {
    if (isLoveAnimalTool(selectedName)) return 0;

    return computeAffordableAmount(
      stock.toDecimalPlaces(0, Decimal.ROUND_DOWN).toNumber(),
      getToolUnitPrice(selected, state),
      state.coins,
      selectedIngredients,
      (name) => inventory[name] ?? new Decimal(0),
      freeAmount,
    );
  };

  const hasRequiredLevel = (tool: Tool) => {
    if (tool.requiredLevel === undefined) {
      return true;
    }

    const ascension = getAscensionLevel({
      experience: state.bumpkin.experience ?? 0,
      ascensionLevel: state.island.ascensionLevel ?? 0,
    });

    if (tool.requiredLevel) {
      return meetsLevelRequirement(ascension, tool.requiredLevel);
    }

    return true;
  };

  const getAction = () => {
    if (isLoveAnimalTool(selectedName)) {
      return (
        <Button
          disabled={
            (inventory[selectedName] ?? new Decimal(0)).gte(1) || lessFunds()
          }
          onClick={(e) => craftAnimalTool(e, 1)}
          className="w-full"
        >
          {t("craft")}
        </Button>
      );
    }

    if (
      !hasRequiredIslandExpansion(state.island.type, selected.requiredIsland)
    ) {
      return (
        <Label type="danger">
          {t("islandupgrade.requiredIsland", {
            islandType: getIslandName(selected.requiredIsland as IslandType),
          })}
        </Label>
      );
    }

    if (!hasRequiredLevel(selected)) {
      return (
        <Label type="danger" className="mx-auto">
          {t("warning.level.required", {
            lvl: selected.requiredLevel?.level ?? 0,
          })}
        </Label>
      );
    }

    if (stock.equals(0)) {
      // During the tutorial phase Axes aren't gem-restockable - the paid
      // budget refreshes at the next level-up instead.
      if (selectedName === "Axe" && isTutorialToolStockPhase(state)) {
        return (
          <Label type="info" className="mx-auto">
            {t("tools.freeAxesAtNextLevel")}
          </Label>
        );
      }

      return <Restock npc={"blacksmith"} />;
    }

    return (
      <div className="flex flex-col space-y-1 w-full">
        {freeAmount > 0 && (
          <Label type="success" className="mx-auto mb-1">
            {t("tools.freeLeft", { amount: freeAmount })}
          </Label>
        )}
        <div className="flex space-x-1 sm:space-x-0 sm:space-y-1 sm:flex-col">
          <Button
            disabled={lessFunds() || lessIngredients() || stock.lessThan(1)}
            onClick={(e) => craft(e, 1)}
          >
            {t("craft")} {"1"}
          </Button>
          {bulkToolCraftAmount > 1 && (
            <div className="relative w-full">
              <Button
                disabled={
                  lessFunds(bulkToolCraftAmount) ||
                  lessIngredients(bulkToolCraftAmount)
                }
                onClick={(e) => craft(e, bulkToolCraftAmount)}
              >
                {t("craft")} {bulkToolCraftAmount}
              </Button>
              {isBuyingFirstAxes && selectedName === "Axe" && (
                <img
                  className="absolute pointer-events-none z-30 animate-pulsate"
                  src={SUNNYSIDE.icons.click_icon}
                  style={{
                    width: `${PIXEL_SCALE * 18}px`,
                    right: `${PIXEL_SCALE * -4}px`,
                    top: `${PIXEL_SCALE * 2}px`,
                  }}
                />
              )}
            </div>
          )}
        </div>
        {/* Craft-max is for established farms. On the tutorial island it
            only duplicates the bulk button (10 free Axes, no coins), so it
            waits for Petal Paradise like the seeds tab's bulk button does. */}
        {hasRequiredIslandExpansion(state.island.type, "spring") &&
          stock.greaterThan(bulkToolCraftAmount) &&
          (() => {
            const craftAllAmount = maxAffordableAmount();
            const stockAmount = stock
              .toDecimalPlaces(0, Decimal.ROUND_DOWN)
              .toNumber();

            const displayAmount =
              craftAllAmount > 0 ? craftAllAmount : stockAmount;

            return (
              <>
                <Button
                  disabled={craftAllAmount <= 0}
                  onClick={(e) => {
                    if (craftAllAmount > 10) {
                      e.stopPropagation();
                      showConfirmCraftAllModal(true);
                    } else {
                      craft(e, craftAllAmount);
                    }
                  }}
                >
                  {t("craft")} {displayAmount}
                </Button>
                {craftAllAmount < stockAmount && (
                  <p className="text-xxs text-center mb-1">
                    {t("tools.insufficientFundsForStock", {
                      stockAmount,
                    })}
                  </p>
                )}
              </>
            );
          })()}
      </div>
    );
  };

  const craftAllAmount = maxAffordableAmount();

  const LAND_TOOLS = getObjectEntries(WORKBENCH_TOOLS).filter(
    ([, tool]) => !tool.disabled && tool.type === "land",
  );

  const WATER_TOOLS = getObjectEntries(WORKBENCH_TOOLS).filter(
    ([, tool]) => !tool.disabled && tool.type === "water",
  );

  const ANIMAL_TOOLS = getKeys(LOVE_ANIMAL_TOOLS);

  // Buy All is a convenience for established farms. On the tutorial island the
  // player is learning to buy tools one at a time, so it stays hidden until
  // they reach Petal Paradise. Uses the expansion check so later islands and
  // ascensions count too.
  const buyAllEnabled =
    (state.settings.toolShop?.buyAllEnabled ?? true) &&
    hasRequiredIslandExpansion(state.island.type, "spring");

  const buyAllPlan = useMemo(
    () =>
      planToolPurchases(state, [
        ...LAND_TOOLS.map(([toolName]) => toolName),
        ...WATER_TOOLS.map(([toolName]) => toolName),
      ]),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [state],
  );

  return (
    <SplitScreenView
      panel={
        <>
          <CraftingRequirements
            gameState={state}
            stock={isLoveAnimalTool(selectedName) ? undefined : stock}
            details={{
              item: selectedName,
            }}
            limit={isLoveAnimalTool(selectedName) ? 1 : undefined}
            requirements={{
              coins: price,
              resources: selectedIngredients,
            }}
            actionView={getAction()}
          />
          <ConfirmationModal
            show={confirmCraftAllModal}
            onHide={() => showConfirmCraftAllModal(false)}
            messages={[
              t("confirmation.craftTools", {
                toolNo: craftAllAmount,
                toolName: getTranslatedItemName(selectedName),
              }),
            ]}
            bodyContent={
              <div className="flex flex-wrap items-center gap-2 w-full mb-1">
                <div className="flex items-center">
                  <img src={SUNNYSIDE.ui.coins} className="h-6 mr-1" />
                  <span className="text-xs">
                    {formatNumber(
                      getToolPrice(selected, craftAllAmount, state),
                    )}
                  </span>
                </div>
                {getObjectEntries(selectedIngredients).map(
                  ([ingredientName, ingredientAmount]) => {
                    if (!ingredientAmount) return null;

                    return (
                      <div key={ingredientName} className="flex items-center">
                        <img
                          src={ITEM_DETAILS[ingredientName].image}
                          className="h-6 mr-1"
                        />
                        <span className="text-xs">
                          {formatNumber(ingredientAmount.mul(craftAllAmount))}
                        </span>
                      </div>
                    );
                  },
                )}
              </div>
            }
            onCancel={() => showConfirmCraftAllModal(false)}
            onConfirm={() => {
              craft(undefined, craftAllAmount);
              showConfirmCraftAllModal(false);
            }}
            confirmButtonLabel={`${t("craft")} ${craftAllAmount}`}
            bumpkinParts={NPC_WEARABLES.blacksmith}
            disabled={
              lessFunds(craftAllAmount) || lessIngredients(craftAllAmount)
            }
          />
        </>
      }
      content={
        <div className="flex flex-col w-full relative">
          <Label type="default" className="mb-1.5">
            {t("landTools")}
          </Label>
          <div className="flex flex-wrap mb-2">
            {LAND_TOOLS.map(([toolName, tool]) => {
              const { requiredIsland } = tool;
              const isLocked =
                !hasRequiredIslandExpansion(
                  state.island.type,
                  requiredIsland,
                ) || !hasRequiredLevel(tool);

              return (
                <Box
                  isSelected={selectedName === toolName}
                  key={toolName}
                  onClick={() => onToolClick(toolName)}
                  image={ITEM_DETAILS[toolName].image}
                  count={inventory[toolName]}
                  secondaryImage={isLocked ? SUNNYSIDE.icons.lock : undefined}
                  showOverlay={isLocked}
                  missingRequirements={!isLocked && lacksRequirements(toolName)}
                />
              );
            })}
          </div>
          <Label type="default" className="mb-1.5">
            {t("waterTools")}
          </Label>
          <div className="flex flex-wrap mb-2">
            {WATER_TOOLS.map(([toolName, tool]) => {
              const { requiredIsland } = tool;
              const isLocked =
                !hasRequiredIslandExpansion(
                  state.island.type,
                  requiredIsland,
                ) || !hasRequiredLevel(tool);

              return (
                <Box
                  isSelected={selectedName === toolName}
                  key={toolName}
                  onClick={() => onToolClick(toolName)}
                  image={ITEM_DETAILS[toolName].image}
                  count={inventory[toolName]}
                  secondaryImage={isLocked ? SUNNYSIDE.icons.lock : undefined}
                  showOverlay={isLocked}
                  missingRequirements={!isLocked && lacksRequirements(toolName)}
                />
              );
            })}
          </div>

          <Label type="default" className="mb-1.5">
            {t("animalTools")}
          </Label>
          <div className="flex flex-wrap mb-2">
            {ANIMAL_TOOLS.map((toolName) => {
              return (
                <Box
                  isSelected={selectedName === toolName}
                  key={toolName}
                  image={ITEM_DETAILS[toolName].image}
                  onClick={() => onToolClick(toolName)}
                  count={inventory[toolName]}
                  missingRequirements={lacksRequirements(toolName)}
                />
              );
            })}
          </div>
          {buyAllEnabled && (
            <div className="mt-2">
              <Button
                disabled={LAND_TOOLS.length === 0 && WATER_TOOLS.length === 0}
                onClick={() => setShowBatchBuy(true)}
              >
                {t("tools.batchBuy")}
              </Button>
            </div>
          )}
          <ToolBatchBuyModal
            show={showBatchBuy}
            onClose={() => setShowBatchBuy(false)}
            tools={[...LAND_TOOLS, ...WATER_TOOLS]}
            settings={state.settings.toolShop?.buyAll ?? {}}
            plan={buyAllPlan}
            coins={state.coins}
            stock={state.stock}
          />
        </div>
      }
    />
  );
};
