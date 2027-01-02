import React, {
  useCallback,
  useContext,
  useSyncExternalStore,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSelector } from "@xstate/react";
import classNames from "classnames";

import { Context } from "features/game/GameProvider";
import {
  type LandscapingPlaceable,
  type LandscapingPlaceableType,
  type MachineInterpreter,
  placeEvent,
} from "features/game/expansion/placeable/landscapingMachine";
import type { PlaceableLocation } from "features/game/types/collectibles";
import { getKeys, getValues } from "lib/object";
import type { PlacedItem } from "features/game/types/game";
import {
  getChestBuds,
  getChestFarmHands,
  getChestItems,
  getChestPets,
} from "./inventory/utils/inventory";
import {
  getChestCategories,
  CHEST_SPECIAL_CATEGORIES,
  type ChestCategoryId,
  type ChestSpecialCategoryId,
} from "./inventory/utils/chestCategories";
import type { ResourceName } from "features/game/types/resources";
import {
  BUILDINGS_DIMENSIONS,
  type BuildingName,
} from "features/game/types/buildings";
import { isPetNFTRevealed, PET_TYPES } from "features/game/types/pets";
import { Box, type BoxProps } from "components/ui/Box";
import { Button } from "components/ui/Button";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import {
  getCollectiblesAcrossLocations,
  getPlacementGroup,
  isTemporaryCollectible,
} from "features/game/lib/collectibleBuilt";
import { SUNNYSIDE } from "assets/sunnyside";
import { isMobile } from "mobile-device-detect";
import { ITEM_ICONS } from "./inventory/Chest";
import { getCurrentBiome } from "features/island/biomes/biomes";
import {
  isBuildingUpgradable,
  makeUpgradableBuildingKey,
  type UpgradableBuildingType,
} from "features/game/events/landExpansion/upgradeBuilding";
import {
  type CollectibleName,
  COLLECTIBLES_DIMENSIONS,
} from "features/game/types/craftables";
import { getBudImage } from "lib/buds/types";
import { getPetImage } from "features/island/pets/lib/petShared";
import {
  needsPlacementConfirmation,
  PlacementConfirmationModal,
} from "features/game/expansion/placeable/PlacementConfirmationModal";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { NFTName } from "features/game/events/landExpansion/placeNFT";
import { NPCPlaceable } from "features/island/bumpkin/components/NPC";
import { PIXEL_SCALE, GRID_WIDTH_PX } from "features/game/lib/constants";
import { getClientToGridOverride } from "features/game/expansion/lib/gridPointer";
import { Section } from "lib/utils/hooks/useScrollIntoView";
import { useNow } from "lib/utils/hooks/useNow";
import { OuterPanel, InnerPanel } from "components/ui/Panel";
import { Tab } from "components/ui/Tab";
import { SquareIcon } from "components/ui/SquareIcon";
import { useSound } from "lib/utils/hooks/useSound";
import { detectCollision } from "features/game/expansion/placeable/lib/collisionDetection";
import { RESOURCE_DIMENSIONS } from "features/game/types/resources";
import type { MachineState } from "features/game/lib/gameMachine";
import { PAINTS, type PaintName } from "features/game/types/paint";
import { paintBrush } from "features/game/expansion/placeable/lib/paintBrush";

const _gameMachineState = (state: MachineState) => state;

export type QuickPanelTabId =
  | ChestCategoryId
  | ChestSpecialCategoryId
  | "paint";
type TabId = QuickPanelTabId;

// Resources and buildings can only be placed on the farm.
const FARM_ONLY_TABS = new Set<TabId>(["resource.nodes", "buildings"]);

// Persists scroll position across panel unmount/remount (item select → place → idle)
let _savedScrollLeft = 0;
let _savedPage = 0;

const TWO_ROW_HEIGHT_PX = PIXEL_SCALE * (13.7 + 4 + 3 + 2) * 2 + 8;

const DRAG_THRESHOLD_PX = 8;

const MOBILE_ITEMS_PER_PAGE = 10;

const ALL_DIMENSIONS: Record<string, { width: number; height: number }> = {
  ...BUILDINGS_DIMENSIONS,
  ...COLLECTIBLES_DIMENSIONS,
  ...RESOURCE_DIMENSIONS,
  Bud: { width: 1, height: 1 },
  Pet: { width: 2, height: 2 },
  FarmHand: { width: 1, height: 1 },
  Bumpkin: { width: 1, height: 1 },
};

/**
 * `LandscapingPlaceableType` requires an id alongside the name for the
 * Bumpkin, but there is only ever one — matches `PlacedBumpkin`'s moveable id.
 */
const BUMPKIN_PLACEABLE_ID = "main";

const getItemDims = (name: string) =>
  ALL_DIMENSIONS[name] ?? { width: 1, height: 1 };

interface DragOrigin {
  startX: number;
  startY: number;
  item: LandscapingPlaceableType;
  activated: boolean;
}

interface Props {
  location: PlaceableLocation;
  onQuickDragChange: (active: boolean) => void;
  // Lifted to the HUD so buying paint in the shop can open the Paint tab.
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  onBuyPaint: () => void;
}

export const LandscapingQuickPanel: React.FC<Props> = ({
  location,
  onQuickDragChange,
  activeTab,
  onTabChange,
  onBuyPaint,
}) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);
  const state = gameState.context.state;
  const now = useNow();
  const tabSound = useSound("tab");
  const button = useSound("button");
  const brush = useSyncExternalStore(paintBrush.subscribe, paintBrush.get);

  const child = gameService.getSnapshot().children
    .landscaping as MachineInterpreter;

  const isIdle = useSelector(child, (s) => s.matches({ editing: "idle" }));
  const movingItem = useSelector(child, (s) => s.context.moving);

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [currentPage, setCurrentPage] = useState(_savedPage);
  const [pendingDragPlacement, setPendingDragPlacement] = useState<{
    gridX: number;
    gridY: number;
    item: LandscapingPlaceableType;
  } | null>(null);

  // ── Quick drag-and-drop state ──────────────────────────────────────────
  const dragRef = useRef<DragOrigin | null>(null);
  const wasDragRef = useRef(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // The panel's DOM is torn down while an item is being placed (the whole grid
  // is hidden unless the machine is idle), so restore on every remount of the
  // scroll container - not just the first mount of this component.
  const setScrollContainer = useCallback((el: HTMLDivElement | null) => {
    scrollContainerRef.current = el;
    if (!el || _savedScrollLeft <= 0) return;

    el.scrollLeft = _savedScrollLeft;
    // Item images can finish loading after mount and change the scroll width,
    // so re-apply once layout has settled.
    requestAnimationFrame(() => {
      el.scrollLeft = _savedScrollLeft;
    });
  }, []);

  // Keep the saved position in sync with wherever the player last scrolled to.
  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    _savedScrollLeft = e.currentTarget.scrollLeft;
  }, []);

  const computeGridPos = useCallback((clientX: number, clientY: number) => {
    // The Phaser farm registers a camera-based converter (there is no
    // GenesisBlock element on the canvas farm).
    const toGrid = getClientToGridOverride();
    if (toGrid) return toGrid(clientX, clientY);

    // Use the actual land center (GenesisBlock element) as the coordinate origin,
    // not the viewport center. When the player scrolls, the land shifts away from
    // the viewport center, so window.innerWidth/2 would give wrong grid coords.
    const land = document
      .getElementById(Section.GenesisBlock)
      ?.getBoundingClientRect();
    const landCenterX = (land?.left ?? 0) + (land?.width ?? 0) / 2;
    const landCenterY = (land?.top ?? 0) + (land?.height ?? 0) / 2;

    return {
      gridX: Math.round((clientX - landCenterX) / GRID_WIDTH_PX),
      gridY: Math.round(-(clientY - landCenterY) / GRID_WIDTH_PX),
    };
  }, []);

  useEffect(() => {
    const sendSelect = (
      item: LandscapingPlaceableType,
      loc: PlaceableLocation,
      freshChild: MachineInterpreter,
    ) => {
      if (item.name === "Bud" || item.name === "Pet") {
        freshChild.send({
          type: "SELECT",
          action: "nft.placed",
          placeable: {
            id: (item as { id: string; name: NFTName }).id,
            name: item.name as NFTName,
          },
          requirements: { coins: 0, ingredients: {} },
          collisionDetected: false,
          location: loc,
        } as any);
      } else if (item.name === "FarmHand") {
        freshChild.send({
          type: "SELECT",
          placeable: {
            name: "FarmHand",
            id: (item as { id: string }).id,
          },
          action: "farmHand.placed",
          requirements: { coins: 0, ingredients: {} },
          collisionDetected: false,
        } as any);
      } else if (item.name === "Bumpkin") {
        freshChild.send({
          type: "SELECT",
          placeable: { name: "Bumpkin", id: BUMPKIN_PLACEABLE_ID },
          action: "bumpkin.placed",
          requirements: { coins: 0, ingredients: {} },
          collisionDetected: false,
        } as any);
      } else {
        freshChild.send({
          type: "SELECT",
          action: placeEvent(item.name as LandscapingPlaceable, loc),
          placeable: { name: item.name as LandscapingPlaceable },
          requirements: { coins: 0, ingredients: {} },
          collisionDetected: false,
          multiple: false,
        } as any);
      }
    };

    const handleMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      if (!drag.activated) {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;

        // Only activate from idle state
        const freshChild = gameService.getSnapshot().children
          .landscaping as MachineInterpreter;
        const machineState = freshChild.getSnapshot();
        if (!machineState.matches({ editing: "idle" })) {
          dragRef.current = null;
          return;
        }

        drag.activated = true;
        wasDragRef.current = true;
        sendSelect(drag.item, location, freshChild);
        freshChild.send({ type: "DRAG" });
        onQuickDragChange(true);
      }

      const { gridX, gridY } = computeGridPos(e.clientX, e.clientY);
      const snap = gameService.getSnapshot().context.state;
      const dims = getItemDims(drag.item.name);
      const collision = detectCollision({
        state: snap,
        position: { x: gridX, y: gridY, ...dims },
        location,
        name: drag.item.name as CollectibleName,
      });

      const freshChild = gameService.getSnapshot().children
        .landscaping as MachineInterpreter;
      freshChild.send({
        type: "UPDATE",
        coordinates: { x: gridX, y: gridY },
        collisionDetected: collision,
      });
    };

    const handleUp = (e: PointerEvent) => {
      const drag = dragRef.current;
      dragRef.current = null;

      if (!drag?.activated) return;

      const { gridX, gridY } = computeGridPos(e.clientX, e.clientY);
      const snap = gameService.getSnapshot().context.state;
      const dims = getItemDims(drag.item.name);
      const collision = detectCollision({
        state: snap,
        position: { x: gridX, y: gridY, ...dims },
        location,
        name: drag.item.name as CollectibleName,
      });

      // Confirmation-required items: stay in dragging state and show modal.
      // The ghost remains visible at the drop position while the user decides.
      if (!collision && needsPlacementConfirmation(drag.item.name)) {
        const freshChild = gameService.getSnapshot().children
          .landscaping as MachineInterpreter;
        freshChild.send({
          type: "UPDATE",
          coordinates: { x: gridX, y: gridY },
          collisionDetected: false,
        });
        setPendingDragPlacement({ gridX, gridY, item: drag.item });
        return;
      }

      const freshChild = gameService.getSnapshot().children
        .landscaping as MachineInterpreter;

      // DROP transitions from dragging → placing
      freshChild.send({ type: "DROP" });

      if (collision) {
        freshChild.send({ type: "BACK" });
      } else {
        freshChild.send({
          type: "UPDATE",
          coordinates: { x: gridX, y: gridY },
          collisionDetected: false,
        });
        freshChild.send({ type: "PLACE", location } as any);
      }

      onQuickDragChange(false);
    };

    const handleCancel = () => {
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag?.activated) return;
      onQuickDragChange(false);
      const freshChild = gameService.getSnapshot().children
        .landscaping as MachineInterpreter;
      freshChild.send({ type: "DROP" });
      freshChild.send({ type: "BACK" });
    };

    window.addEventListener("pointermove", handleMove, { capture: true });
    window.addEventListener("pointerup", handleUp, { capture: true });
    window.addEventListener("pointercancel", handleCancel, { capture: true });
    return () => {
      window.removeEventListener("pointermove", handleMove, { capture: true });
      window.removeEventListener("pointerup", handleUp, { capture: true });
      window.removeEventListener("pointercancel", handleCancel, {
        capture: true,
      });
    };
  }, [location, gameService, onQuickDragChange, computeGridPos]);

  const handleDragStart = useCallback(
    (e: React.PointerEvent, item: LandscapingPlaceableType) => {
      e.stopPropagation();
      wasDragRef.current = false;
      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        item,
        activated: false,
      };
    },
    [],
  );

  // ── Chest inventory ────────────────────────────────────────────────────
  // The Pet House only accepts pets - mirror Chest.tsx's petHouse gating so
  // this panel doesn't offer decorations/boosts/buildings/etc that can't
  // actually be placed there.
  const buds = location === "petHouse" ? {} : getChestBuds(state);
  const petsNFTs = getChestPets(state.pets?.nfts ?? {});
  const farmHands =
    location === "petHouse" ? {} : getChestFarmHands(state.farmHands);

  // The interior floors have no floating farm hand row (see LandscapingHud), so
  // this tab is where the player's own Bumpkin is placed there. Like the farm
  // hands above, it only appears while it isn't standing somewhere already.
  const canPlaceBumpkin =
    (location === "interior" || location === "level_one") &&
    !!state.bumpkin &&
    !state.bumpkin.coordinates;
  const chestMap = getChestItems(state);
  const biome = useMemo(() => getCurrentBiome(state.island), [state.island]);

  const collectibleNames = useMemo(
    () =>
      getKeys(chestMap)
        .filter((item) => chestMap[item]?.gt(0))
        .filter((item) => (location === "petHouse" ? item in PET_TYPES : true)),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [chestMap, location],
  );

  // ── Group items (shared with the chest) ────────────────────────────────
  const categories = getChestCategories(state, collectibleNames);

  const specialCounts: Record<ChestSpecialCategoryId, number> = {
    buds: getKeys(buds).length,
    petNFTs: getKeys(petsNFTs).length,
    farmHands: Object.keys(farmHands).length + (canPlaceBumpkin ? 1 : 0),
  };

  // ── Tab definitions (mirror the chest categories) ──────────────────────
  const tabs: {
    id: TabId;
    label: string;
    icon: string;
    farmOnly?: boolean;
    hasItems: boolean;
  }[] = [
    ...CHEST_SPECIAL_CATEGORIES.map((category) => ({
      id: category.id,
      label: t(category.id),
      icon: category.icon,
      hasItems: specialCounts[category.id] > 0,
    })),
    ...categories.map((category) => ({
      id: category.id,
      label: t(category.id),
      icon: category.icon,
      farmOnly: FARM_ONLY_TABS.has(category.id),
      hasItems: category.items.length > 0,
    })),
  ];

  // Only show tabs that have items, matching the chest (which hides empty
  // categories). Resources/buildings are additionally limited to the farm.
  const visibleTabs = tabs.filter(
    (tab) => (!tab.farmOnly || location === "farm") && tab.hasItems,
  );

  // Paint is always offered (pets can't be painted, so not in the Pet
  // House): with no paint it says where to get some.
  const canPaint = location !== "petHouse";
  if (canPaint) {
    visibleTabs.push({
      id: "paint",
      label: t("landscape.paint"),
      icon: ITEM_DETAILS["Red Paint"].image,
      hasItems: true,
    });
  }

  // Fall back to the first visible tab when the active one has no items.
  const effectiveTab: TabId | undefined = visibleTabs.some(
    (tab) => tab.id === activeTab,
  )
    ? activeTab
    : visibleTabs[0]?.id;

  // The brush only lives while the Paint tab is open.
  useEffect(() => {
    if (effectiveTab !== "paint") paintBrush.set(null);
  }, [effectiveTab]);
  useEffect(() => () => paintBrush.set(null), []);

  const ownedPaints = getKeys(PAINTS).filter((name: PaintName) =>
    state.inventory[name]?.gte(1),
  );
  // Something here is painted, so the eraser has work to do.
  const placedHere: Partial<Record<string, PlacedItem[]>> | undefined =
    location === "home"
      ? state.home.collectibles
      : location === "interior"
        ? state.interior.ground.collectibles
        : location === "level_one"
          ? state.interior.level_one?.collectibles
          : location === "farm"
            ? state.collectibles
            : undefined;
  const hasPainted = getValues(placedHere ?? {}).some((placed) =>
    // Chest copies keep their paint but have no coordinates.
    placed?.some((item) => !!item.coordinates && !!item.paint),
  );
  const brushPaint: PaintName | null =
    brush && brush !== "eraser" ? `${brush} Paint` : null;
  const brushEmpty =
    (!!brushPaint && !state.inventory[brushPaint]?.gte(1)) ||
    (brush === "eraser" && !hasPainted);
  // Out of the picked colour (or nothing left to erase): drop the brush so
  // presses select again.
  useEffect(() => {
    if (brushEmpty) paintBrush.set(null);
  }, [brushEmpty]);

  // ── Placement helpers ──────────────────────────────────────────────────
  const doPlace = (item: LandscapingPlaceableType) => {
    if (item.name === "Bud" || item.name === "Pet") {
      child.send({
        type: "SELECT",
        action: "nft.placed",
        placeable: { id: item.id, name: item.name as NFTName },
        location,
      });
    } else if (item.name === "FarmHand") {
      child.send({
        type: "SELECT",
        placeable: { name: "FarmHand", id: item.id },
        action: "farmHand.placed",
        requirements: { coins: 0, ingredients: {} },
      });
    } else if (item.name === "Bumpkin") {
      child.send({
        type: "SELECT",
        placeable: { name: "Bumpkin", id: BUMPKIN_PLACEABLE_ID },
        action: "bumpkin.placed",
        requirements: { coins: 0, ingredients: {} },
      });
    } else {
      child.send({
        type: "SELECT",
        action: placeEvent(item.name as LandscapingPlaceable, location),
        placeable: {
          name: item.name as LandscapingPlaceable,
        } as LandscapingPlaceableType,
        multiple: true,
      });
    }
  };

  const handleClick = (item: LandscapingPlaceableType) => {
    if (wasDragRef.current) {
      wasDragRef.current = false;
      return;
    }
    _savedPage = currentPage;
    doPlace(item);
  };

  // ── Image resolver ─────────────────────────────────────────────────────
  const getItemImage = (name: CollectibleName) => {
    const level = isBuildingUpgradable(name as BuildingName)
      ? state[makeUpgradableBuildingKey(name as UpgradableBuildingType)].level
      : undefined;
    return (
      ITEM_ICONS(state.season.season, biome, level)[name] ??
      ITEM_DETAILS[name]?.image
    );
  };

  // ── Items for the active tab ───────────────────────────────────────────
  const items = useMemo(() => {
    if (effectiveTab === "paint") {
      const paints = ownedPaints.map((name) => (
        <Box
          key={name}
          count={state.inventory[name]}
          image={ITEM_DETAILS[name].image}
          tooltip={getTranslatedItemName(name)}
          isSelected={brush === PAINTS[name]}
          onClick={() =>
            paintBrush.set(brush === PAINTS[name] ? null : PAINTS[name])
          }
        />
      ));
      if (!hasPainted) return paints;
      return [
        ...paints,
        <Box
          key="eraser"
          image={SUNNYSIDE.icons.cancel}
          tooltip={t("landscape.paint.eraser")}
          isSelected={brush === "eraser"}
          onClick={() => paintBrush.set(brush === "eraser" ? null : "eraser")}
        />,
      ];
    }

    const wrapBox = (
      key: string,
      item: LandscapingPlaceableType,
      boxNode: React.ReactElement<BoxProps>,
      // Disabled boxes must not start a drag either, or the item could still be
      // dragged onto the map and have the placement rejected on drop.
      disabled = false,
    ) =>
      React.cloneElement(boxNode, {
        key,
        style: { touchAction: "none" },
        onPointerDown: disabled
          ? undefined
          : (e: React.PointerEvent<HTMLDivElement>) => handleDragStart(e, item),
      });

    if (effectiveTab === "buds") {
      return getKeys(buds).map((budId) => {
        const image = getBudImage(Number(budId));
        const item: LandscapingPlaceableType = {
          name: "Bud",
          id: String(budId),
        };
        return wrapBox(
          `bud-${budId}`,
          item,
          <Box
            image={image}
            iconClassName={classNames("scale-[1.8] origin-bottom absolute", {
              "top-1": buds[budId].type === "Retreat",
              "left-1": buds[budId].type === "Plaza",
            })}
            onClick={() => handleClick(item)}
          />,
        );
      });
    }

    if (effectiveTab === "petNFTs") {
      return getKeys(petsNFTs).map((petId) => {
        const revealed = isPetNFTRevealed(Number(petId), now);
        const image = getPetImage("happy", Number(petId));
        const item: LandscapingPlaceableType = {
          name: "Pet",
          id: String(petId),
        };
        return wrapBox(
          `pet-${petId}`,
          item,
          <Box
            image={image}
            className={!revealed ? "opacity-50" : ""}
            onClick={() => {
              if (!revealed) return;
              handleClick(item);
            }}
          />,
        );
      });
    }

    if (effectiveTab === "farmHands") {
      const boxes = Object.keys(farmHands).map((id) => {
        const image = SUNNYSIDE.achievement.farmHand;
        const item: LandscapingPlaceableType = { name: "FarmHand", id };
        return wrapBox(
          `farmhand-${id}`,
          item,
          <Box image={image} onClick={() => handleClick(item)}>
            <NPCPlaceable
              parts={farmHands[id].equipped}
              width={PIXEL_SCALE * 12}
            />
          </Box>,
        );
      });

      if (canPlaceBumpkin && state.bumpkin) {
        const item: LandscapingPlaceableType = {
          name: "Bumpkin",
          id: BUMPKIN_PLACEABLE_ID,
        };
        // The player comes first, ahead of their farm hands.
        boxes.unshift(
          wrapBox(
            "bumpkin",
            item,
            <Box
              image={SUNNYSIDE.icons.player}
              onClick={() => handleClick(item)}
            >
              <NPCPlaceable
                parts={state.bumpkin.equipped}
                width={PIXEL_SCALE * 12}
              />
            </Box>,
          ),
        );
      }

      return boxes;
    }

    const category = categories.find((c) => c.id === effectiveTab);
    if (!category) return [];

    return category.items.map((name) => {
      const image = getItemImage(name as CollectibleName);
      const item: LandscapingPlaceableType = {
        name: name as CollectibleName | BuildingName | ResourceName,
      };
      // Only one temporary collectible of a name may be on the map at a time
      // (see placeCollectible), so grey out any that already has a placement
      // rather than letting the player drag out a copy that gets rejected.
      const alreadyPlaced =
        isTemporaryCollectible(name) &&
        getPlacementGroup(name).some((groupName) =>
          getCollectiblesAcrossLocations(state, groupName).some(
            (placed) => !!placed.coordinates,
          ),
        );

      return wrapBox(
        name,
        item,
        <Box
          count={chestMap[name]}
          image={image}
          tooltip={getTranslatedItemName(name)}
          disabled={alreadyPlaced}
          // Bottom-right cross, so a greyed tile reads as "can't place this"
          // rather than as a loading or locked state.
          secondaryImage={alreadyPlaced ? SUNNYSIDE.icons.cancel : undefined}
          onClick={() => handleClick(item)}
        />,
        alreadyPlaced,
      );
    });
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [
    effectiveTab,
    chestMap,
    buds,
    petsNFTs,
    farmHands,
    canPlaceBumpkin,
    state.bumpkin,
    state.inventory,
    brush,
    hasPainted,
    now,
  ]);

  const totalPages = Math.ceil(items.length / MOBILE_ITEMS_PER_PAGE);
  // The list can get shorter without a tab click (buying paint opens the Paint
  // tab), so keep the page within it.
  const page = Math.max(0, Math.min(currentPage, totalPages - 1));
  const pagedItems = isMobile
    ? items.slice(
        page * MOBILE_ITEMS_PER_PAGE,
        (page + 1) * MOBILE_ITEMS_PER_PAGE,
      )
    : items;

  return (
    <>
      {isIdle && !(isMobile && movingItem) && (
        <div
          className="absolute bottom-0 left-0 right-0"
          data-prevent-drag-scroll
          style={{ zIndex: 49 }}
        >
          {/* Header row */}
          <div className="flex items-center justify-between px-2 pb-1">
            <div className="flex items-center">
              <img src={SUNNYSIDE.icons.drag} className="h-4 mr-1" />
              <span className="text-white text-xs">
                {effectiveTab === "paint"
                  ? t("landscape.paint.hint")
                  : "Quick drag and drop"}
              </span>
            </div>
            <img
              src={
                isCollapsed
                  ? SUNNYSIDE.icons.chevron_up
                  : SUNNYSIDE.icons.chevron_down
              }
              className="h-4 cursor-pointer"
              onClick={() => {
                button.play();
                setIsCollapsed((c) => !c);
              }}
            />
          </div>

          {!isCollapsed && (
            <OuterPanel hasTabs className="relative !rounded-none">
              {/* Tab bar */}
              <div
                className="absolute flex"
                style={{
                  top: `${PIXEL_SCALE * 1}px`,
                  left: 0,
                  right: `${PIXEL_SCALE * 1}px`,
                }}
              >
                <div className="flex overflow-x-auto scrollbar-hide">
                  {visibleTabs.map((tab, index) => (
                    <Tab
                      key={tab.id}
                      isFirstTab={index === 0}
                      className="relative mr-1"
                      isActive={effectiveTab === tab.id}
                      onClick={() => {
                        tabSound.play();
                        onTabChange(tab.id);
                        setCurrentPage(0);
                        _savedScrollLeft = 0;
                        _savedPage = 0;
                      }}
                    >
                      <SquareIcon icon={tab.icon} width={7} />
                      {!isMobile && (
                        <span className="text-xs sm:text-sm ml-1 whitespace-nowrap">
                          {tab.label}
                        </span>
                      )}
                    </Tab>
                  ))}
                </div>
              </div>

              {/* Item grid */}
              <InnerPanel>
                <div
                  ref={setScrollContainer}
                  onScroll={handleScroll}
                  className={classNames("flex items-center", {
                    "overflow-x-auto scrollable overflow-y-hidden pb-1":
                      !isMobile,
                  })}
                  style={{ height: `${TWO_ROW_HEIGHT_PX}px` }}
                >
                  {isMobile && totalPages > 1 && (
                    <img
                      src={SUNNYSIDE.icons.arrow_left}
                      className={classNames("h-6 flex-shrink-0 mr-1", {
                        "opacity-30 pointer-events-none": page === 0,
                        "cursor-pointer": page > 0,
                      })}
                      onClick={() => {
                        button.play();
                        setCurrentPage(page - 1);
                      }}
                    />
                  )}

                  <div
                    className={
                      isMobile ? "flex-1 overflow-hidden h-full" : "h-full"
                    }
                  >
                    {pagedItems.length > 0 ? (
                      <div
                        style={{
                          display: "grid",
                          gridTemplateRows: "1fr 1fr",
                          gridAutoFlow: "column",
                          gridAutoColumns: "max-content",
                          alignItems: "start",
                          height: "100%",
                          width: isMobile ? undefined : "max-content",
                        }}
                      >
                        {pagedItems}
                      </div>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center gap-1 px-4">
                        <span className="text-xs text-center">
                          {effectiveTab === "paint"
                            ? t("landscape.paint.none")
                            : t("statements.empty.chest")}
                        </span>
                        {effectiveTab === "paint" && (
                          <Button className="w-auto" onClick={onBuyPaint}>
                            {t("landscape.paint.buy")}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {isMobile && totalPages > 1 && (
                    <img
                      src={SUNNYSIDE.icons.arrow_right}
                      className={classNames("h-6 flex-shrink-0 ml-1", {
                        "opacity-30 pointer-events-none":
                          page >= totalPages - 1,
                        "cursor-pointer": page < totalPages - 1,
                      })}
                      onClick={() => {
                        button.play();
                        setCurrentPage(page + 1);
                      }}
                    />
                  )}
                </div>
              </InnerPanel>
            </OuterPanel>
          )}
        </div>
      )}

      {pendingDragPlacement && (
        <PlacementConfirmationModal
          itemName={pendingDragPlacement.item.name}
          onCancel={() => {
            const freshChild = gameService.getSnapshot().children
              .landscaping as MachineInterpreter;
            freshChild.send({ type: "DROP" });
            freshChild.send({ type: "BACK" });
            onQuickDragChange(false);
            setPendingDragPlacement(null);
          }}
          onConfirm={() => {
            const { gridX, gridY } = pendingDragPlacement;
            const freshChild = gameService.getSnapshot().children
              .landscaping as MachineInterpreter;
            freshChild.send({ type: "DROP" });
            freshChild.send({
              type: "UPDATE",
              coordinates: { x: gridX, y: gridY },
              collisionDetected: false,
            });
            freshChild.send({ type: "PLACE", location } as any);
            onQuickDragChange(false);
            setPendingDragPlacement(null);
          }}
        />
      )}
    </>
  );
};
