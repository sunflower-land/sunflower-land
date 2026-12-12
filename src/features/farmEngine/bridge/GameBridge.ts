import type { NavigateOptions } from "react-router";
import type { BuildingName } from "features/game/types/buildings";
import type { MachineInterpreter } from "features/game/lib/gameMachine";
import type { MachineInterpreter as LandscapingInterpreter } from "features/game/expansion/placeable/landscapingMachine";
import type {
  InventoryItemName,
  Reward,
  AnimalBounty,
} from "features/game/types/game";
import type { GlobalModal } from "features/game/components/modal/ModalProvider";
import type { CaveTutorialSeen } from "features/cave/lib/onboarding";
import { requestFlowerHarvest } from "features/game/actions/requestFlowerHarvest";
import {
  subscribeSelector,
  type EqualityFn,
  type StateSelector,
  type Unsubscribe,
} from "./subscriptions";
import { AnchorRegistry } from "./anchors";

/**
 * The UI preferences the DOM farm reads from GameProvider's React context.
 * FarmPhaser pushes them into this store on change so canvas code can read and
 * subscribe without touching React.
 */
export type UiPrefs = {
  selectedItem?: InventoryItemName;
  showTimers: boolean;
  showAnimations: boolean;
  enableQuickSelect: boolean;
};

export type UiPrefsBridge = {
  get(): UiPrefs;
  subscribe(listener: (prefs: UiPrefs) => void): Unsubscribe;
};

export type LandscapingBridge = {
  /** The landscaping child machine, present only while gameMachine is in the `landscaping` state. */
  get(): LandscapingInterpreter | undefined;
  send: (...args: Parameters<LandscapingInterpreter["send"]>) => void;
};

/**
 * In-world modals: Phaser renders the sprite and detects the click; the modal
 * itself is UI and stays React. FarmModals.tsx hosts one modal per name.
 * Add a name here + a case there when a new in-world interaction needs a modal.
 */
export type FarmModalName =
  | "snorkler"
  | "sharkBumpkin"
  | "travelTeaser"
  | "restockBoat"
  | "laTomatina"
  | "islandUpgrader"
  | "pontoon"
  | "expansionRequirements"
  | "seasonalSeed"
  | "nonFertilePlot"
  | "lavaPit"
  | "flowerBed"
  | "flowerInstaGrow"
  | "flowerCongratulations"
  | "beehiveLevel"
  | "beehiveSwarm"
  | "upgradeSaltFarm"
  | "fisherman"
  | "waterTrap"
  | "crustaceanCaught"
  // Buildings (Phase 5). "cooking" covers the five Recipes-flow buildings.
  | "cooking"
  | "market"
  | "workbench"
  | "waterWell"
  | "composter"
  | "craftingBox"
  | "fishMarket"
  | "agingShed"
  | "cropMachine"
  | "buildingConstructing"
  | "buildingDestroyed"
  | "buildingLevelLocked"
  // Collectibles (Phase 6)
  | "collectibleConstructing"
  | "renewCollectible"
  | "temporaryCollectible"
  | "letterBox"
  | "saltSculpture"
  | "genieLamp"
  | "manekiNekoReveal"
  | "festiveTreeReveal"
  | "festiveTreeGifted"
  | "magicBeanReveal"
  | "nyonStatue"
  | "observatory"
  | "weatherPlot"
  | "renewPetShrine"
  | "obsidianShrine"
  | "removeWarning"
  | "fishingChallenge"
  | "bedFarmhand"
  | "projectComplete"
  | "villageProject"
  | "renewWeather"
  | "renewWeatherItem"
  | "upgradeLure"
  | "communityBin"
  | "communityBinVisitor"
  | "bumpkinPainting"
  | "wardrobe"
  | "animalDetails"
  | "animalLocked"
  | "mutantAnimal"
  | "greenhouseOil"
  // Characters (Phase 7)
  | "bumpkinPlayer"
  | "farmHandEquip"
  | "pet"
  | "airdrop"
  // Visiting (Phase 9)
  | "farmHelped";

export type FarmModalRequest = {
  name: FarmModalName;
  data?: unknown;
};

/**
 * Pixel-perfect nudging for the selected placement [MovableComponent's
 * pixel-perfect disc + arrows]. The controller owns the state and the commit;
 * this is the handle the React disc row drives it through.
 */
export type LandscapingControls = {
  pixelPerfect: boolean;
  togglePixelPerfect(): void;
  /** One source pixel per press; the controller clamps to the DOM's +/-8. */
  nudge(dx: number, dy: number): void;
  /** False once an axis is maxed, so the UI hides that arrow like the DOM. */
  canNudge: { up: boolean; down: boolean; left: boolean; right: boolean };
  /** The saved offset plus this session's nudge is not zero. */
  hasOffset: boolean;
  /** [MovableComponent resetPixelOffset] back onto the grid. */
  reset(): void;
};

/** The animal house's React panels, opened from the in-room Phaser controls. */
export type AnimalHouseModal =
  | "shop"
  | "upgrade"
  | "feeder"
  // [ApplyMudButton.tsx] the pigpen's Apply Mud flow.
  | "applyMud"
  | null;

/**
 * Non-null exactly while a bounty deal is picked, the quick-sell panel is
 * open or a Pig is being picked for a trade-in — the states that replace the
 * room's normal chrome.
 */
export type AnimalDealState = {
  /** The bounty being exchanged; unset while the sell panel waits for one. */
  deal?: AnimalBounty;
  /** React: the animal whose AnimalDeal confirmation is showing. */
  selectedId?: string;
  /** [BarnInside.tsx showSellPanel] the quick-sell panel is docked. */
  sellPanel?: boolean;
  /** Bulk sell marks, bounty id -> animal id [useBountySaleSelection]. */
  pending?: Record<string, string>;
  /** Phaser -> React: the animal just clicked; React consumes and clears it. */
  clickedId?: string;
  /** [PigpenInside.tsx tradeInMode] picking a Pig to trade in. */
  tradeIn?: boolean;
} | null;

/** Which of the Cave's React panels is open [Cave.tsx modal state]. */
export type CaveModal =
  | { name: "machine"; machineId: string }
  | { name: "expansion" }
  | { name: "merchant" }
  | null;

/**
 * What the Cave's in-room pieces and its React panels share [Cave.tsx]:
 * the open panel (Phaser opens, React closes) and which tutorial steps were
 * acknowledged (unset until either side has read them from storage).
 */
export type CaveUiState = {
  modal: CaveModal;
  tutorialSeen?: CaveTutorialSeen;
};

export type FarmModalBridge = {
  open(modal: FarmModalName, data?: unknown): void;
  subscribe(listener: (request: FarmModalRequest) => void): Unsubscribe;
  /**
   * Close `modal` if it is the one open and `matches` its data (any data
   * when omitted) — e.g. an animal's details closing on its level-up
   * [Cow.tsx onLevelUp].
   */
  close(modal: FarmModalName, matches?: (data: unknown) => boolean): void;
  subscribeClose(
    listener: (
      modal: FarmModalName,
      matches?: (data: unknown) => boolean,
    ) => void,
  ): Unsubscribe;
};

/**
 * [Cow.tsx / Chicken.tsx InfoPopover] the 1s notice over an animal (no
 * food, not enough food, no medicine...), keyed by animal id. `show` false
 * is the popover's 200ms fade-out before the entry goes.
 */
export type AnimalMessages = Record<string, { message: string; show: boolean }>;

/** Resource node kinds the ResourcesUI overlay knows how to describe. */
export type ResourceHoverKind =
  | "tree"
  | "stone"
  | "iron"
  | "gold"
  | "crimstone"
  | "sunstone"
  | "ascensionCrystal"
  | "oil"
  | "fruitPatch"
  | "flowerBed"
  | "beehive"
  | "salt"
  | "waterTrap";

/** The in-world entity the pointer is over (drives React popovers). */
export type HoveredEntity =
  | { type: "crop"; id: string }
  | { type: "resource"; kind: ResourceHoverKind; id: string }
  /** [BuildingImageWrapper] a building the Bumpkin's level can't use yet. */
  | { type: "buildingLocked"; name: BuildingName; anchorId: string }
  | null;

/**
 * A chest reward awaiting collection (crops, trees): Phaser detected the
 * click, React runs the chest/captcha flow at `anchorId` and reports back
 * through onResult so the renderer can complete (or abandon) the collect.
 */
export type PendingChestReward = {
  anchorId: string;
  reward: Reward;
  collectedItem?: InventoryItemName;
  onResult: (success: boolean) => void;
} | null;

/**
 * A quick-select seed picker request (fruit patches): Phaser detected an
 * empty-patch click without a plantable seed, React shows the DOM QuickSelect
 * disc row at the patch anchor [FruitPatch.tsx].
 */
export type QuickSelectRequest = {
  anchorId: string;
  patchId: string;
} | null;

/**
 * [GreenhousePot.tsx] a growing pot was clicked: React shows the crop's
 * TimerPopover beside the pot anchor for 2s.
 */
export type PotTimerRequest = {
  anchorId: string;
  potId: number;
} | null;

/**
 * [GreenhousePot.tsx showOilWarning] an empty pot can't take the chosen seed
 * for lack of oil: React shows the danger label beside the pot for 2s.
 */
export type PotOilWarning = {
  anchorId: string;
  oilRequired: number;
} | null;

/**
 * A clicked SFT's detail popover [SFTDetailPopover.tsx / Bud.tsx]: Phaser
 * detects the click and registers the shared anchor; React renders the
 * name/buffs/trade panel beside it.
 */
/**
 * Overlap disambiguation [MovableComponent]: several placeables share the
 * clicked origin tile — React shows a picker; the choice sends MOVE.
 */
export type OverlapMenuRequest = {
  anchorId: string;
  choices: { id: string; name: string }[];
  /**
   * The anchor's width in world px, so the menu can take the map's zoom the
   * way the DOM menu (rendered inside the zoomed map) does.
   */
  worldWidth: number;
} | null;

export type SftPopoverRequest = {
  anchorId: string;
  name?: string;
  budId?: number;
  /** Expiring boosts show a time-remaining label [PetShrine.tsx]. */
  expiresAt?: number;
  /** Monuments show cheer progress instead of buffs [Monument.tsx]. */
  cheersProgress?: string;
  /** A growing Magic Bean shows "Ready in" instead of buffs [Bean.tsx]. */
  readyAt?: number;
  /** Maneki Neko adds its next-shake countdown [ManekiNeko.tsx]. */
  variant?: "manekiNeko";
  /**
   * Headless UI anchor: "left start" (default) top-aligns with the node;
   * "left" centres on the button, which in the DOM has no height, so on the
   * node's top edge.
   */
  align?: "start" | "center";
  /** Shown while hovered (closes on pointer-out), not on a click. */
  hover?: boolean;
  /** Weather items add their status label [WeatherItem.tsx]. */
  weather?: { status: "ready" | "active" | "used"; canRenew: boolean };
} | null;

/**
 * [CommunityBin.tsx VisitorBin] the fetched bin a visitor sees: closed once
 * they have dropped (or it is full) and today's progress. Null until loaded.
 */
export type CommunityBinView = { closed: boolean; percentage: number } | null;

export type ValueStore<T> = {
  get(): T;
  set(value: T): void;
  subscribe(listener: (value: T) => void): Unsubscribe;
};

function createValueStore<T>(initial: T): ValueStore<T> {
  let value = initial;
  const listeners = new Set<(value: T) => void>();
  return {
    get: () => value,
    set: (next) => {
      if (next === value) return;
      value = next;
      listeners.forEach((listener) => listener(value));
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * The single crossing point between the engine and the rest of the app. One
 * instance per mounted farm; handed to the scene via its constructor — never
 * via game.registry or module globals.
 *
 * - dispatch: Phaser -> machine. Same events, same payloads React sends today.
 * - select/subscribe: machine -> Phaser, always through a fine-grained
 *   selector with an equality fn. See subscriptions.ts.
 * - ui: GameProvider's context prefs (selected item, timers, animations).
 * - anchors: world-position -> screen-rect registry for React overlay UI.
 * - openModal: screen-centred global modals stay React; this is the typed
 *   route to them.
 */
export interface GameBridge {
  dispatch: MachineInterpreter["send"];
  requestFlowerHarvest(id: string): void;
  confirmFlowerHarvest(id: string): void;
  select<S>(selector: StateSelector<S>): S;
  subscribe<S>(
    selector: StateSelector<S>,
    onChange: (slice: S) => void,
    equals?: EqualityFn<S>,
  ): Unsubscribe;
  ui: UiPrefsBridge;
  landscaping: LandscapingBridge;
  anchors: AnchorRegistry;
  openModal: (modal: GlobalModal) => void;
  farmModal: FarmModalBridge;
  /** Pointer-over entity, for React popovers/tooltips. */
  hover: ValueStore<HoveredEntity>;
  quickSelect: ValueStore<QuickSelectRequest>;
  potTimer: ValueStore<PotTimerRequest>;
  potOilWarning: ValueStore<PotOilWarning>;
  sftPopover: ValueStore<SftPopoverRequest>;
  overlapMenu: ValueStore<OverlapMenuRequest>;
  /**
   * Whether any farm modal currently covers the scene. Scene-side feedback
   * (the "+N" yield floats) waits on this: a claim made from inside a modal
   * would otherwise animate and expire behind it, so the player never sees
   * what they collected.
   */
  modalOpen: ValueStore<boolean>;
  /**
   * Which animal-house modal the in-room Phaser controls have asked for
   * [AnimalHouseControls -> AnimalHouseUI]. The controls draw and detect;
   * React still owns the panels.
   */
  animalHouseModal: ValueStore<AnimalHouseModal>;
  /** The Cave's open panel + tutorial acknowledgements [CaveUI]. */
  caveUi: ValueStore<CaveUiState>;
  /**
   * Listen to every event sent to the game machine (xstate onEvent) — for
   * transient reactions like the home building's collect heart.
   */
  onGameEvent: (listener: (event: { type: string }) => void) => Unsubscribe;
  /** Chest-reward handoff: Phaser click -> React chest/captcha -> back. */
  chestReward: ValueStore<PendingChestReward>;
  /**
   * Animal-bounty exchange mode [BarnInside.tsx `deal` + `showSellPanel`]:
   * React (the shop modal's sell tab, or the quick-sell panel) sets the deal;
   * Phaser dims invalid animals and reports the clicked one back via
   * `clickedId`; React confirms through the AnimalDeal modal or, in bulk
   * mode, marks the pair.
   */
  animalDeal: ValueStore<AnimalDealState>;
  /** The animals' InfoPopover notices [AnimalHouseRenderer -> AnimalHouseUI]. */
  animalMessages: ValueStore<AnimalMessages>;
  /**
   * The placement being moved in landscaping. Renderers hide their copy of it
   * so the drag preview is the only one on screen — otherwise the original
   * (and anything anchored to it, like a building's NPC) lingers behind.
   */
  landscapingMoving: ValueStore<{
    id: string;
    name: string;
    /** True only while the pointer is actually dragging the item — the
     *  renderers hide the original then (the preview takes over); a mere
     *  selection keeps the real item visible under the tint. */
    dragging?: boolean;
  } | null>;
  /** Present while a placement is selected in landscaping. */
  landscapingControls: ValueStore<LandscapingControls | null>;
  /** The visited farm's Community Bin, published by the React host. */
  communityBin: ValueStore<CommunityBinView>;
  /**
   * [Placeable.tsx] the new-item ghost's DOM chrome — the "Drag me" hint and
   * the "Pixel perfect" label — drawn by React over the ghost's anchor.
   */
  ghostChrome: ValueStore<{
    hint: boolean;
    /** A paint-brush item: the hint reads "Tap tiles to paint or erase". */
    paint: boolean;
    pixelPerfect: boolean;
    /** The ghost's footprint width in world (source) px. */
    width: number;
  } | null>;
  /**
   * Select an inventory item (GameProvider's shortcutItem) — resources
   * auto-select their tool on strike, exactly like the DOM components.
   */
  selectItem: (item: InventoryItemName) => void;
  /**
   * Route navigation for buildings that leave the farm (barn, hen house,
   * home interiors...). Wired to react-router's navigate by the overlay.
   */
  navigateTo: (path: string, options?: NavigateOptions) => void;
  /** Tear down everything the bridge owns. FarmPhaser calls this on unmount. */
  dispose(): void;
}

const DEFAULT_UI_PREFS: UiPrefs = {
  selectedItem: undefined,
  showTimers: true,
  showAnimations: true,
  enableQuickSelect: false,
};

const prefsEqual = (a: UiPrefs, b: UiPrefs) =>
  a.selectedItem === b.selectedItem &&
  a.showTimers === b.showTimers &&
  a.showAnimations === b.showAnimations &&
  a.enableQuickSelect === b.enableQuickSelect;

export function createGameBridge({
  gameService,
}: {
  gameService: MachineInterpreter;
}): {
  bridge: GameBridge;
  setUiPrefs: (prefs: UiPrefs) => void;
  /** FarmPhaser wires ModalProvider's openModal in an effect after mount. */
  setOpenModal: (openModal: (modal: GlobalModal) => void) => void;
  /** FarmPhaser wires GameProvider's shortcutItem in an effect after mount. */
  setSelectItem: (selectItem: (item: InventoryItemName) => void) => void;
  /** The overlay wires react-router's navigate in an effect after mount. */
  setNavigate: (
    navigate: (path: string, options?: NavigateOptions) => void,
  ) => void;
} {
  const subscriptions = new Set<Unsubscribe>();
  const anchors = new AnchorRegistry();

  let prefs = DEFAULT_UI_PREFS;
  const prefsListeners = new Set<(prefs: UiPrefs) => void>();

  let openModalImpl: (modal: GlobalModal) => void = () => {
    // wired by setOpenModal; a modal request before mount completes is dropped
  };
  let selectItemImpl: (item: InventoryItemName) => void = () => {
    // wired by setSelectItem
  };
  let navigateImpl: (path: string, options?: NavigateOptions) => void = () => {
    // wired by setNavigate
  };

  const farmModalListeners = new Set<(request: FarmModalRequest) => void>();
  const farmModalCloseListeners = new Set<
    (modal: FarmModalName, matches?: (data: unknown) => boolean) => void
  >();
  const flowerCongratulations = new Set<string>();
  let disposed = false;

  const reportFlowerSaveTimeout = () => {
    if (!disposed) bridge.openModal("FARM_SAVE_TIMEOUT");
  };

  const showNextFlowerCongratulations = async () => {
    for (const id of flowerCongratulations) {
      let opened = false;
      // A previous harvest may have already discovered this flower species.
      await requestFlowerHarvest(
        gameService,
        id,
        () => {
          if (disposed) return;
          opened = true;
          bridge.farmModal.open("flowerCongratulations", id);
        },
        reportFlowerSaveTimeout,
      );
      if (opened) return;
      flowerCongratulations.delete(id);
    }
  };

  const bridge: GameBridge = {
    dispatch: ((...args: Parameters<MachineInterpreter["send"]>) =>
      gameService.send(...args)) as MachineInterpreter["send"],

    requestFlowerHarvest: (id) => {
      if (disposed || flowerCongratulations.has(id)) return;
      void requestFlowerHarvest(
        gameService,
        id,
        () => {
          if (disposed) return;
          flowerCongratulations.add(id);
          if (flowerCongratulations.size === 1) {
            bridge.farmModal.open("flowerCongratulations", id);
          }
        },
        reportFlowerSaveTimeout,
      );
    },

    confirmFlowerHarvest: (id) => {
      if (flowerCongratulations.values().next().value !== id) return;
      gameService.send({ type: "flower.harvested", id });
      bridge.farmModal.close("flowerCongratulations", (data) => data === id);
      flowerCongratulations.delete(id);
      void showNextFlowerCongratulations();
    },

    select: (selector) => selector(gameService.getSnapshot()),

    subscribe: (selector, onChange, equals) => {
      const unsubscribe = subscribeSelector(
        gameService,
        selector,
        onChange,
        equals,
      );
      subscriptions.add(unsubscribe);
      return () => {
        subscriptions.delete(unsubscribe);
        unsubscribe();
      };
    },

    ui: {
      get: () => prefs,
      subscribe: (listener) => {
        prefsListeners.add(listener);
        return () => prefsListeners.delete(listener);
      },
    },

    landscaping: {
      get: () =>
        gameService.getSnapshot().children.landscaping as
          | LandscapingInterpreter
          | undefined,
      send: (...args) => {
        const landscaping = gameService.getSnapshot().children.landscaping as
          | LandscapingInterpreter
          | undefined;
        landscaping?.send(...args);
      },
    },

    anchors,

    openModal: (modal) => openModalImpl(modal),

    farmModal: {
      open: (modal, data) =>
        farmModalListeners.forEach((listener) =>
          listener({ name: modal, data }),
        ),
      subscribe: (listener) => {
        farmModalListeners.add(listener);
        return () => farmModalListeners.delete(listener);
      },
      close: (modal, matches) =>
        farmModalCloseListeners.forEach((listener) => listener(modal, matches)),
      subscribeClose: (listener) => {
        farmModalCloseListeners.add(listener);
        return () => farmModalCloseListeners.delete(listener);
      },
    },

    hover: createValueStore<HoveredEntity>(null),
    quickSelect: createValueStore<QuickSelectRequest>(null),
    potTimer: createValueStore<PotTimerRequest>(null),
    potOilWarning: createValueStore<PotOilWarning>(null),
    modalOpen: createValueStore<boolean>(false),
    animalHouseModal: createValueStore<AnimalHouseModal>(null),
    caveUi: createValueStore<CaveUiState>({ modal: null }),
    animalDeal: createValueStore<AnimalDealState>(null),
    animalMessages: createValueStore<AnimalMessages>({}),
    landscapingMoving: createValueStore<{
      id: string;
      name: string;
      dragging?: boolean;
    } | null>(null),
    landscapingControls: createValueStore<LandscapingControls | null>(null),
    communityBin: createValueStore<CommunityBinView>(null),
    ghostChrome: createValueStore<{
      hint: boolean;
      paint: boolean;
      pixelPerfect: boolean;
      width: number;
    } | null>(null),
    sftPopover: createValueStore<SftPopoverRequest>(null),
    overlapMenu: createValueStore<OverlapMenuRequest>(null),
    onGameEvent: (listener) => {
      // Same rethrow hazard as subscribeSelector: xstate runs eventListeners
      // in a loop that propagates, so an unguarded listener here would take
      // down every listener behind it and the send() that triggered it.
      const guarded = (event: { type: string }) => {
        try {
          listener(event);
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error("[farmEngine] game event listener threw", error);
        }
      };
      gameService.onEvent(guarded);
      return () => {
        gameService.off(guarded);
      };
    },
    chestReward: createValueStore<PendingChestReward>(null),
    selectItem: (item) => selectItemImpl(item),
    navigateTo: (path, options) => navigateImpl(path, options),

    dispose: () => {
      disposed = true;
      flowerCongratulations.clear();
      subscriptions.forEach((unsubscribe) => unsubscribe());
      subscriptions.clear();
      prefsListeners.clear();
      farmModalListeners.clear();
      farmModalCloseListeners.clear();
      anchors.dispose();
    },
  };

  const setUiPrefs = (next: UiPrefs) => {
    if (prefsEqual(prefs, next)) return;
    prefs = next;
    prefsListeners.forEach((listener) => listener(prefs));
  };

  const setOpenModal = (openModal: (modal: GlobalModal) => void) => {
    openModalImpl = openModal;
  };

  const setSelectItem = (selectItem: (item: InventoryItemName) => void) => {
    selectItemImpl = selectItem;
  };

  const setNavigate = (
    navigate: (path: string, options?: NavigateOptions) => void,
  ) => {
    navigateImpl = navigate;
  };

  return { bridge, setUiPrefs, setOpenModal, setSelectItem, setNavigate };
}

/** [GreenhousePot.tsx plantSeed] the oil warning, shown for 2s. */
export function flashPotOilWarning(
  bridge: Pick<GameBridge, "potOilWarning">,
  anchorId: string,
  oilRequired: number,
) {
  const request: PotOilWarning = { anchorId, oilRequired };
  bridge.potOilWarning.set(request);
  setTimeout(() => {
    if (bridge.potOilWarning.get() === request) {
      bridge.potOilWarning.set(null);
    }
  }, 2000);
}
