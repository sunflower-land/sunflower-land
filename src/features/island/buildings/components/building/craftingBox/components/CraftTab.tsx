/* oxlint-disable react-hooks/exhaustive-deps */
import React, { useContext, useState, useEffect, useMemo, useRef } from "react";
import { useSelector } from "@xstate/react";
import type {
  MachineInterpreter,
  MachineState,
} from "features/game/lib/gameMachine";
import type { CraftingQueueItem } from "features/game/types/game";
import Decimal from "decimal.js-light";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { type RecipeIngredient, RECIPES } from "features/game/lib/crafting";
import { getCurrentChapter } from "features/game/types/chapters";
import {
  getRecipeIngredientsForName,
  padRecipeIngredients,
} from "./craftingBoxUtils";
import {
  findMatchingRecipe,
  getBoostedCraftingTime,
} from "features/game/events/landExpansion/startCrafting";
import { computeReadyAt } from "features/game/lib/boostWindows";
import { useSound } from "lib/utils/hooks/useSound";
import { availableWardrobe } from "features/game/events/landExpansion/equip";
import { getChestItems } from "features/island/hud/components/inventory/utils/inventory";
import { CraftingQueue } from "./CraftingQueue";
import { IngredientGrid } from "./IngredientGrid";
import { CraftingHeader } from "./CraftingHeader";
import { ResourceInventory } from "./ResourceInventory";
import { CraftDetails } from "./CraftDetails";
import { CraftButton } from "./CraftButton";
import { CraftTimer } from "./CraftTimer";
import { useVipAccess } from "lib/utils/hooks/useVipAccess";
import { gameAnalytics } from "lib/gameAnalytics";
import { useCraftingQueue } from "./useCraftingQueue";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import { Panel } from "components/ui/Panel";
import { ModalOverlay } from "components/ui/ModalOverlay";
import { Button } from "components/ui/Button";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import vipIcon from "assets/icons/vip.webp";
import { randomID } from "lib/utils/random";
import { playActionSound } from "lib/utils/actionSounds";

const _state = (state: MachineState) => state.context.state;

const MAX_CRAFTING_SLOTS = 4;

export type CraftTabSelection = {
  itemId?: string;
  preparingSlot?: number;
};

interface Props {
  gameService: MachineInterpreter;
  selectedItems: (RecipeIngredient | null)[];
  setSelectedItems: (items: (RecipeIngredient | null)[]) => void;
  onClose?: () => void;
  initialSelection?: CraftTabSelection | null;
  onQueueSelectionChange?: (selection: CraftTabSelection) => void;
}

export const CraftTab: React.FC<Props> = ({
  gameService,
  selectedItems,
  setSelectedItems,
  onClose = () => {},
  initialSelection,
  onQueueSelectionChange,
}) => {
  const { openModal } = useContext(ModalContext);
  const { t } = useAppTranslation();
  const state = useSelector(gameService, _state);
  const { inventory, wardrobe, craftingBox } = state;
  const { recipes } = craftingBox;
  const {
    craftingQueue,
    timings,
    cooking,
    queue,
    readyProducts,
    liveDisplayItems,
    defaultQueueItem,
    effectiveReadyAt,
    craftingStatus,
    craftingReadyAt,
    boxFreeAt,
    windows,
    now,
  } = useCraftingQueue(craftingBox);

  const currentChapter = getCurrentChapter(now);
  const isVIP = useVipAccess({ game: state });
  const availableSlots = isVIP ? MAX_CRAFTING_SLOTS : 1;
  const isQueueFull = craftingQueue.length >= availableSlots;

  const [failedAttempt, setFailedAttempt] = useState(false);
  const [showCraftingQueueVipModal, setShowCraftingQueueVipModal] =
    useState(false);
  const prevSelectedItemsRef = useRef(selectedItems);
  const [selectedIngredient, setSelectedIngredient] =
    useState<RecipeIngredient | null>(null);
  const isPending = craftingStatus === "pending";
  const isCrafting = craftingStatus === "crafting";
  const isIdle = craftingStatus === "idle";
  const canAddToQueue = isCrafting && isVIP && !isQueueFull;

  const [selectedItemId, setSelectedItemId] = useState<string | null>(() => {
    if (initialSelection?.itemId) return initialSelection.itemId;
    if (initialSelection?.preparingSlot != null) return null;
    if (readyProducts.length > 0) return readyProducts[0].id;
    if (cooking) return cooking.id;
    return null;
  });

  const [preparingSlotIndex, setPreparingSlotIndex] = useState(() => {
    if (initialSelection?.preparingSlot != null && canAddToQueue) {
      return initialSelection.preparingSlot;
    }
    return 0;
  });

  const viewedItem = useMemo(() => {
    if (selectedItemId) {
      const found = liveDisplayItems.find((i) => i.id === selectedItemId);
      if (found) return found;
    }
    return cooking ?? defaultQueueItem;
  }, [selectedItemId, liveDisplayItems, cooking, defaultQueueItem]);

  const autoSelectedReadyRef = useRef(
    initialSelection == null && readyProducts.length > 0,
  );
  useEffect(() => {
    if (autoSelectedReadyRef.current && readyProducts.length > 0) {
      const padded = getRecipeIngredientsForName(
        readyProducts[0].name,
        recipes,
      );
      if (padded.some((i) => i != null)) {
        setSelectedItems(padded);
      }
      autoSelectedReadyRef.current = false;
    }
  }, [readyProducts, recipes, setSelectedItems]);

  const viewedReadyAt = viewedItem.readyAt || effectiveReadyAt;
  const remainingTime = useMemo(() => {
    if (
      craftingStatus !== "crafting" ||
      viewedReadyAt == null ||
      typeof viewedReadyAt !== "number" ||
      !Number.isFinite(viewedReadyAt)
    ) {
      return null;
    }
    return Math.max(0, viewedReadyAt - now);
  }, [craftingStatus, viewedReadyAt, now]);

  const button = useSound("button");

  const selectIngredient = (ingredient: RecipeIngredient | null) => {
    button.play();
    setSelectedIngredient(ingredient);
  };

  const remainingInventory = useMemo(() => {
    // Get available items (excluding placed items) and spread with inventory for any missing items
    const chestItems = getChestItems(state);
    const updatedInventory = { ...inventory, ...chestItems };

    // Subtract selected items
    return selectedItems.reduce((acc, item) => {
      const collectible = item?.collectible;
      if (collectible && acc[collectible]) {
        acc[collectible] = acc[collectible].minus(1);
      }
      return acc;
    }, updatedInventory);
  }, [inventory, selectedItems, state]);

  const remainingWardrobe = useMemo(() => {
    const updatedWardrobe = availableWardrobe(state);

    selectedItems.forEach((item) => {
      const wearable = item?.wearable;
      if (wearable && updatedWardrobe[wearable]) {
        updatedWardrobe[wearable] = updatedWardrobe[wearable] - 1;
      }
    });
    return updatedWardrobe;
  }, [wardrobe, selectedItems, state]);

  const isCraftingBoxEmpty = useMemo(() => {
    return selectedItems.every((item) => item === null);
  }, [selectedItems]);

  /** Failed attempt: set on pending, reset on crafting or when ingredients change */
  useEffect(() => {
    const selectedItemsChanged = prevSelectedItemsRef.current !== selectedItems;
    prevSelectedItemsRef.current = selectedItems;

    if (craftingStatus !== "pending" || selectedItemsChanged) {
      setFailedAttempt(false);
    } else {
      setFailedAttempt(true);
    }
  }, [craftingStatus, selectedItems]);

  /**
   * Find the recipe that matches the selected items.
   * Use RECIPES (full set) to match - same as API startCrafting - so we find
   * all valid recipes, not just those in craftingBox.recipes.
   */
  const recipesToMatch = useMemo(() => ({ ...RECIPES, ...recipes }), [recipes]);
  const currentRecipe = useMemo(
    () => findMatchingRecipe(selectedItems, recipesToMatch) ?? null,
    [selectedItems, recipesToMatch],
  );
  const isBaseInstantRecipe = currentRecipe?.time === 0;

  const hasIngredient = (ingredient: RecipeIngredient) =>
    (ingredient.collectible &&
      (remainingInventory[ingredient.collectible] ?? new Decimal(0))?.gte(1)) ||
    (ingredient.wearable && (remainingWardrobe[ingredient.wearable] ?? 0) >= 1);

  /**
   * Drag and drop
   */
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    ingredient: RecipeIngredient,
    sourceIndex?: number,
  ) => {
    if (
      isViewingMode ||
      isPending ||
      (isCrafting && !canAddToQueue && preparingSlotIndex === 0)
    ) {
      e.preventDefault();
      return;
    }

    // If dragging from grid, check if there's an ingredient
    if (sourceIndex !== undefined && !selectedItems[sourceIndex]) {
      e.preventDefault();
      return;
    }

    // If dragging from resources, check if player has the ingredient
    if (sourceIndex === undefined && !hasIngredient(ingredient)) {
      e.preventDefault();
      return;
    }

    setSelectedIngredient(ingredient);
    e.dataTransfer.setData(
      "application/json",
      JSON.stringify({ ingredient, sourceIndex }),
    );
  };

  const handleDrop = (
    e: React.DragEvent<HTMLDivElement>,
    targetIndex: number,
  ) => {
    try {
      const data = JSON.parse(e.dataTransfer.getData("application/json"));
      const { ingredient, sourceIndex } = data as {
        ingredient: RecipeIngredient;
        sourceIndex?: number;
      };

      // If dragging from resources, check if player has enough
      if (
        sourceIndex === undefined &&
        ingredient.collectible &&
        remainingInventory[ingredient.collectible]?.lessThanOrEqualTo(0)
      ) {
        return;
      }

      const newSelectedItems = [...selectedItems];

      // If dragging between grid squares, swap the ingredients
      if (sourceIndex !== undefined) {
        newSelectedItems[sourceIndex] = newSelectedItems[targetIndex];
        newSelectedItems[targetIndex] = ingredient;
      } else {
        // If dragging from resources, just place the ingredient
        newSelectedItems[targetIndex] = ingredient;
      }

      setSelectedItems(newSelectedItems);
      playActionSound("place_item");
    } catch (error) {
      // oxlint-disable-next-line no-console
      console.error("Invalid drag data", error);
    }
  };

  const handleBoxSelect = (index: number) => {
    if (isPending || (isCrafting && !canAddToQueue && preparingSlotIndex === 0))
      return;

    const newSelectedItems = [...selectedItems];

    if (!selectedItems[index]?.collectible && !selectedItems[index]?.wearable) {
      // If the box is empty, add the selected resource
      if (selectedIngredient && !hasIngredient(selectedIngredient)) return;

      newSelectedItems[index] = selectedIngredient;
    } else if (
      selectedItems[index].collectible === selectedIngredient?.collectible &&
      selectedItems[index].wearable === selectedIngredient?.wearable
    ) {
      // If the box has the same resource, set it to null
      newSelectedItems[index] = null;
    } else {
      // If the box has a different resource, replace it
      if (selectedIngredient && !hasIngredient(selectedIngredient)) return;

      newSelectedItems[index] = selectedIngredient;
    }

    setSelectedItems(newSelectedItems);
    if (newSelectedItems[index]) playActionSound("place_item");
    else if (selectedItems[index]) playActionSound("pickup_item");
  };

  const handleIngredientSelect = (ingredient: RecipeIngredient) => {
    selectIngredient(ingredient);
  };

  const handleCraft = () => {
    if (craftingStatus === "pending") return;

    const wasAddingToQueue = preparingSlotIndex > 0;
    const queueItemId = randomID();

    gameService.send({
      type: "crafting.started",
      ingredients: selectedItems,
      queueItemId,
    });
    playActionSound(isBaseInstantRecipe ? "craft_collect" : "craft_start");
    if (!currentRecipe) gameService.send({ type: "SAVE" });

    if (wasAddingToQueue && isBaseInstantRecipe) {
      setSelectedItemId(cooking?.id ?? null);
      setPreparingSlotIndex(0);
      onQueueSelectionChange?.({ itemId: cooking?.id });
      setSelectedItems(padRecipeIngredients(null));
      setSelectedIngredient(null);
      return;
    }

    if (wasAddingToQueue && currentRecipe) {
      // Mirrors the reducer exactly, so the optimistic slot does not flicker to a
      // different time on the next server frame: the box-free time (derived, and
      // skipping instant procs), clamped to now, and the same anchored-vs-chained
      // decision.
      const isChained = boxFreeAt !== undefined && boxFreeAt > now;
      const recipeStartAt = isChained ? boxFreeAt : now;

      const { seconds: recipeTime, baseDurationMs } = getBoostedCraftingTime({
        game: state,
        time: currentRecipe.time,
        now,
      });

      const isInstant = recipeTime === 0;
      const newItem: CraftingQueueItem = {
        id: queueItemId,
        ...currentRecipe,
        startedAt: isInstant ? now : isChained ? undefined : recipeStartAt,
        readyAt: isInstant
          ? now
          : computeReadyAt({
              startedAt: recipeStartAt,
              baseDurationMs,
              windows,
            }),
        baseDurationMs,
      };

      setSelectedItemId(queueItemId);
      setPreparingSlotIndex(0);
      onQueueSelectionChange?.({ itemId: queueItemId });
      setSelectedItems(getRecipeIngredientsForName(newItem.name, recipes));
      setSelectedIngredient(null);
    } else if (wasAddingToQueue) {
      setSelectedItemId(cooking?.id ?? null);
      setPreparingSlotIndex(0);
      onQueueSelectionChange?.({ itemId: cooking?.id });
      setSelectedItems(getCurrentCraftingRecipeIngredients());
      setSelectedIngredient(null);
    }
  };

  const handleAddToQueue = () => {
    if (isBaseInstantRecipe) {
      handleCraft();
      return;
    }

    if (!isVIP) {
      setShowCraftingQueueVipModal(true);
      return;
    }
    handleCraft();
  };

  const handleCollect = () => {
    const nextCooking = queue[0] ?? cooking;
    gameService.send({ type: "crafting.collected" });
    playActionSound("craft_collect");
    setSelectedItemId(nextCooking?.id ?? null);
    setPreparingSlotIndex(0);
    onQueueSelectionChange?.({ itemId: nextCooking?.id });
    if (nextCooking) {
      setSelectedItems(getRecipeIngredientsForName(nextCooking.name, recipes));
    }
    // When no next item: keep selectedItems as-is so the collected recipe stays in the grid for re-crafting
  };

  const handleClearIngredients = () => {
    button.play();
    setSelectedItemId(cooking?.id ?? craftingQueue[0]?.id ?? null);
    setPreparingSlotIndex(0);
    onQueueSelectionChange?.({ itemId: cooking?.id ?? craftingQueue[0]?.id });
    if (preparingSlotIndex > 0 && canAddToQueue) {
      setSelectedItems(getCurrentCraftingRecipeIngredients());
    } else {
      setSelectedItems(padRecipeIngredients(null));
    }
    setSelectedIngredient(null);
  };

  const getRecipeIngredientsForItem = (item: CraftingQueueItem) =>
    getRecipeIngredientsForName(item.name, recipes);
  const getCurrentCraftingRecipeIngredients = () =>
    cooking
      ? getRecipeIngredientsForName(cooking.name, recipes)
      : padRecipeIngredients(null);

  const handleQueueSlotSelect = (
    slotIndex: number,
    isEmpty: boolean,
    item?: CraftingQueueItem,
  ) => {
    const isSameSlotSelected =
      (isEmpty && preparingSlotIndex === slotIndex) ||
      (!isEmpty && item && selectedItemId === item.id);
    if (isSameSlotSelected) return;

    if (isEmpty) {
      if (!canAddToQueue) {
        if (!isVIP && !isCrafting) {
          return;
        }
      }
      setSelectedItemId(null);
      setPreparingSlotIndex(slotIndex);
      onQueueSelectionChange?.({ preparingSlot: slotIndex });
      setSelectedItems(padRecipeIngredients(null));
      setSelectedIngredient(null);
    } else if (item) {
      setSelectedItemId(item.id);
      setPreparingSlotIndex(0);
      onQueueSelectionChange?.({ itemId: item.id });
      setSelectedItems(getRecipeIngredientsForItem(item));
      setSelectedIngredient(null);
    } else {
      setSelectedItemId(cooking?.id ?? null);
      setPreparingSlotIndex(0);
      onQueueSelectionChange?.({ itemId: cooking?.id });
      setSelectedItems(getCurrentCraftingRecipeIngredients());
      setSelectedIngredient(null);
    }
  };

  const handleCancelQueuedItem = () => {
    if (!selectedItemId) return;
    gameService.send({
      type: "crafting.cancelled",
      queueItemId: selectedItemId,
    });
    playActionSound("pickup_item");
    setSelectedItemId(cooking?.id ?? null);
    setPreparingSlotIndex(0);
    onQueueSelectionChange?.({ itemId: cooking?.id });
    setSelectedItems(getCurrentCraftingRecipeIngredients());
    setSelectedIngredient(null);
  };

  const handleInstantCraft = (
    cost: number,
    paymentMethod: "gems" | "coins" = "gems",
  ) => {
    gameService.send({ type: "crafting.spedUp", paymentMethod });
    playActionSound("speed_up");
    gameAnalytics.trackSink({
      currency: paymentMethod === "coins" ? "Coins" : "Gem",
      amount: cost,
      item: "Instant Craft",
      type: "Fee",
    });

    const nextCooking = queue[0];
    setSelectedItemId(nextCooking?.id ?? null);
    setPreparingSlotIndex(0);
    onQueueSelectionChange?.({ itemId: nextCooking?.id });
    setSelectedItems(
      nextCooking
        ? getRecipeIngredientsForName(nextCooking.name, recipes)
        : getCurrentCraftingRecipeIngredients(),
    );
    setSelectedIngredient(null);
  };

  const canEditGrid = cooking == null || preparingSlotIndex > 0;
  const isPreparingQueueSlot = preparingSlotIndex > 0;
  const viewingState = useMemo(() => {
    const isViewingMode = cooking != null && !isPreparingQueueSlot;
    const isViewingQueuedRecipe =
      selectedItemId != null && selectedItemId !== cooking?.id;
    return {
      isViewingMode,
      isViewingInProgressItem:
        isViewingMode &&
        (selectedItemId === cooking?.id || selectedItemId == null),
      isViewingQueuedRecipe,
      isViewingReadyItem:
        craftingStatus === "crafting" &&
        viewedItem.readyAt > 0 &&
        viewedItem.readyAt <= now,
      isViewingInProgressRecipe: isViewingMode,
    };
  }, [
    cooking,
    selectedItemId,
    isPreparingQueueSlot,
    craftingStatus,
    viewedItem.readyAt,
    now,
  ]);

  const {
    isViewingMode,
    isViewingInProgressItem,
    isViewingQueuedRecipe,
    isViewingReadyItem,
    isViewingInProgressRecipe,
  } = viewingState;

  const isDisabled =
    isPending ||
    (isCrafting && !canAddToQueue && !isBaseInstantRecipe) ||
    isCraftingBoxEmpty ||
    isViewingInProgressRecipe ||
    isViewingQueuedRecipe;

  /**
   * The instant the craft on screen would START, which is what the duration
   * preview projects the boost windows from.
   *
   * `boxFreeAt` is when the WHOLE queue finishes, so it is the right anchor for a
   * craft that is not queued yet - that is exactly where `startCrafting` chains a
   * new one to. It is the WRONG anchor for a craft already IN the queue: the last
   * entry would be projected from its own END, reading the boost state after it
   * has finished, so a booster still running through part of it shows as already
   * expired and the craft reads fully unboosted.
   *
   * A queued craft therefore projects from its own derived start. A craft that
   * has already begun falls through to the fallback; its panel shows a live
   * countdown rather than this preview.
   */
  const viewedStartsAt = useMemo(() => {
    const fallback =
      boxFreeAt !== undefined && boxFreeAt > now ? boxFreeAt : now;

    if (isPreparingQueueSlot || selectedItemId == null) return fallback;

    // `timings` is indexed against the raw queue, while the slots render a
    // reordered view, so match on id rather than slot position.
    const index = craftingQueue.findIndex(({ id }) => id === selectedItemId);
    const ownStart = index === -1 ? undefined : timings[index]?.startedAt;

    return ownStart !== undefined && ownStart > now ? ownStart : fallback;
  }, [
    boxFreeAt,
    now,
    isPreparingQueueSlot,
    selectedItemId,
    craftingQueue,
    timings,
  ]);

  // `cooking` comes from the hook, so this is the DERIVED ready time - the gem
  // price must be quoted off the wait the player can actually see, or the client
  // charges something the server will not.
  const speedUpReadyAt = cooking?.readyAt ?? craftingReadyAt;

  return (
    <>
      <CraftingHeader
        isPending={isPending}
        isCrafting={isCrafting}
        isViewingReadyItem={isViewingReadyItem}
        isViewingQueuedRecipe={isViewingQueuedRecipe}
        isPreparingQueueSlot={isPreparingQueueSlot}
        isDisabled={isDisabled}
        onClearIngredients={handleClearIngredients}
      />
      <div className="flex mb-2">
        <IngredientGrid
          selectedItems={selectedItems}
          onBoxSelect={handleBoxSelect}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          canEditGrid={canEditGrid}
          isPending={isPending}
          disabled={
            isViewingMode ||
            isPending ||
            (isCrafting && !canAddToQueue && !isPreparingQueueSlot)
          }
        />

        {/** Arrow */}
        <div className="flex items-center justify-center flex-grow">
          <img
            src={SUNNYSIDE.icons.arrow_right}
            className="pointer-events-none mb-2"
            style={{
              width: `${PIXEL_SCALE * 8}px`,
              height: `${PIXEL_SCALE * 8}px`,
            }}
          />
        </div>

        {/** Crafting Result */}
        <div className="flex flex-col items-center justify-center flex-grow">
          <CraftDetails
            recipe={currentRecipe}
            isPending={isPending}
            failedAttempt={failedAttempt}
          />
          <CraftTimer
            state={state}
            recipe={currentRecipe}
            remainingTime={remainingTime}
            isIdle={isIdle}
            showRecipeContext={!isViewingInProgressItem && !isViewingReadyItem}
            startsAt={viewedStartsAt}
            key={`${currentRecipe?.name}-${selectedItemId ?? preparingSlotIndex}`}
          />
          <CraftButton
            isCrafting={isCrafting}
            isPending={isPending}
            isViewingReadyItem={isViewingReadyItem}
            handleCollect={handleCollect}
            handleCraft={handleCraft}
            onAddToQueue={handleAddToQueue}
            handleCancelQueuedItem={
              isViewingReadyItem ? undefined : handleCancelQueuedItem
            }
            isCraftingBoxEmpty={isCraftingBoxEmpty}
            selectedItems={selectedItems}
            inventory={inventory}
            wardrobe={wardrobe}
            state={state}
            readyAt={speedUpReadyAt}
            onInstantCraft={handleInstantCraft}
            isQueueFull={isQueueFull && !isBaseInstantRecipe}
            isPreparingQueueSlot={
              isPreparingQueueSlot && !isViewingInProgressItem
            }
            isViewingQueuedRecipe={isViewingQueuedRecipe}
          />
        </div>
      </div>

      <CraftingQueue
        readyProducts={readyProducts}
        displayItems={liveDisplayItems}
        onClose={onClose}
        selectedItemId={selectedItemId}
        selectedPreparingSlotIndex={preparingSlotIndex}
        onSlotSelect={handleQueueSlotSelect}
        silentWhenEmpty={!isVIP && !isCrafting}
      />

      <ResourceInventory
        remainingInventory={remainingInventory}
        selectedIngredient={selectedIngredient}
        onIngredientSelect={handleIngredientSelect}
        onDragStart={handleDragStart}
        canEditGrid={canEditGrid}
        isPending={isPending}
        disabled={
          isViewingMode ||
          isPending ||
          (isCrafting && !canAddToQueue && !isPreparingQueueSlot)
        }
        discoveredRecipes={state.craftingBox.recipes}
        currentChapter={currentChapter}
      />

      <ModalOverlay
        show={showCraftingQueueVipModal}
        onBackdropClick={() => setShowCraftingQueueVipModal(false)}
      >
        <Panel>
          <div className="p-2 text-sm">
            <p className="mb-1.5">{t("crafting.vipCraftingQueue")}</p>
          </div>
          <div className="flex space-x-1 justify-end">
            <Button onClick={() => setShowCraftingQueueVipModal(false)}>
              {t("close")}
            </Button>
            <Button
              className="relative"
              onClick={() => {
                onClose();
                openModal("BUY_BANNER");
              }}
            >
              <img
                src={vipIcon}
                alt="VIP"
                className="absolute w-6 sm:w-4 -top-[1px] -right-[2px]"
              />
              <span>{t("upgrade")}</span>
            </Button>
          </div>
        </Panel>
      </ModalOverlay>
    </>
  );
};
