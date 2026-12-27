/**
 * A wrapper that provides game state and dispatches events
 */
import { useState, useCallback, useEffect } from "react";
import { useActorRef, useSelector } from "@xstate/react";
import React, { useContext } from "react";

import * as Auth from "features/auth/lib/Provider";
import {
  cacheShortcutItems,
  cacheShortcuts,
  getShortcuts,
  removeShortcut as removeShortcutFromCache,
} from "features/farming/hud/lib/shortcuts";
import {
  startGame,
  type MachineInterpreter,
  type MachineState,
} from "./lib/gameMachine";
import { prepareGameService } from "./lib/gameService";
import type { InventoryItemName } from "./types/game";
import {
  cacheShowAnimationsSetting,
  getShowAnimationsSetting,
} from "features/farming/hud/lib/animations";
import {
  cacheEnableQuickSelectSetting,
  cacheShowFullMoonSeedsInQuickSelectSetting,
  getEnableQuickSelectSetting,
  getShowFullMoonSeedsInQuickSelectSetting,
} from "features/farming/hud/lib/quickSelect";
import {
  cacheShowTimersSetting,
  getShowTimersSetting,
} from "features/farming/hud/lib/timers";
import {
  cacheWanderingFarmHandsSetting,
  getWanderingFarmHandsSetting,
} from "features/farming/hud/lib/wanderingFarmHands";
import {
  cacheGpuAccelerationSetting,
  getGpuAccelerationSetting,
} from "features/farming/hud/lib/gpuAcceleration";
import { initInteractionMetrics } from "./lib/interactionMetrics";
import { ART_MODE, type AuthMachineState } from "features/auth/lib/authMachine";
import { installPreviewShareHelper } from "./lib/preview/previewShare";

const _authMachineState = (state: AuthMachineState) => state;
const _gameMachineState = (state: MachineState) => state;

interface GameContext {
  shortcutItem: (item: InventoryItemName) => void;
  shortcutItems: (
    items: InventoryItemName[],
    options?: { activateFirst?: boolean },
  ) => void;
  removeShortcut: (item: InventoryItemName) => void;
  shortcuts: InventoryItemName[];
  selectedItem?: InventoryItemName;
  gameService: MachineInterpreter;
  showAnimations: boolean;
  toggleAnimations: () => void;
  enableQuickSelect: boolean;
  toggleQuickSelect: () => void;
  showFullMoonSeedsInQuickSelect: boolean;
  toggleFullMoonSeedsInQuickSelect: () => void;
  showTimers: boolean;
  toggleTimers: () => void;
  wanderingFarmHands: boolean;
  toggleWanderingFarmHands: () => void;
  gpuAcceleration: boolean;
  toggleGpuAcceleration: () => void;
  fromRoute?: string;
  setFromRoute: (route: string) => void;
}

export const Context = React.createContext<GameContext>({} as GameContext);

/**
 * The machine only reads a /visit/:id URL when the session first loads. A tab
 * already running the game that lands on one without a reload (a pasted or
 * clicked link only changes the hash, or Back to an earlier visit) has to
 * start that visit itself, or the farm routes fall through to "Island not
 * found".
 *
 * After a failed visit, a re-check on a transition may start any farm except
 * the one that failed (a link that arrived while it was loading), since that
 * /visit/:id can still be in the URL and would be retried forever. A real
 * navigation (`isNavigation`) may retry it.
 *
 * `setFromRoute` is reset for a visit that starts from the player's own farm,
 * so "End visit" doesn't return to a route an earlier in-app visit stored.
 */
const startVisitFromUrl = (
  gameService: MachineInterpreter,
  setFromRoute: (route: string) => void,
  isNavigation = false,
) => {
  if (ART_MODE) return;

  const landId = Number(window.location.hash.match(/^#\/visit\/(\d+)/)?.[1]);
  if (!landId) return;

  const snapshot = gameService.getSnapshot();

  if (
    snapshot.matches("playing") ||
    (snapshot.matches("visiting") && snapshot.context.farmId !== landId) ||
    (snapshot.matches("landToVisitNotFound") &&
      (isNavigation || landId !== snapshot.context.failedVisitLandId))
  ) {
    if (snapshot.matches("playing")) setFromRoute("/");

    gameService.send({ type: "VISIT", landId });
  }
};

// States that hold someone else's farm, which END_VISIT swaps back out.
const isAwayFromOwnFarm = (state: MachineState) =>
  state.matches("visiting") || state.matches("landToVisitNotFound");

export const GameProvider: React.FC<React.PropsWithChildren> = ({
  children,
}) => {
  const { authService } = useContext(Auth.Context);
  const authState = useSelector(authService, _authMachineState);

  // One machine for the life of the provider: useActorRef starts a new
  // service whenever it is handed a new one.
  const [gameMachine] = useState(() => startGame(authState.context));

  const gameService = prepareGameService(
    useActorRef(gameMachine) as MachineInterpreter,
  );

  const [fromRoute, setFromRoute] = useState<string | undefined>();

  useEffect(() => {
    initInteractionMetrics();
    // Harness hook (docs/phaser-farm-migration/scripts): always in dev, and
    // in a production build only with localStorage["phaserFarm.hooks"] set,
    // so the React and Phaser farms can be profiled from the same bundle.
    let harness = import.meta.env.DEV;
    try {
      harness ||= !!localStorage.getItem("phaserFarm.hooks");
    } catch {
      // storage unavailable
    }
    if (!harness) return;
    const hooks = window as { __gameService?: MachineInterpreter };
    hooks.__gameService = gameService;
    // A stale global would pin the old interpreter until overwritten.
    return () => {
      if (hooks.__gameService === gameService) delete hooks.__gameService;
    };
  }, [gameService]);

  // ART_MODE / PR previews: expose `__sflPreview.link()` on the console so a
  // tester can copy a URL that reproduces the state they clicked into.
  useEffect(() => {
    if (!ART_MODE) return;
    return installPreviewShareHelper(
      () => gameService.getSnapshot().context.state,
    );
  }, [gameService]);

  useEffect(() => {
    // Called with the browser event when the URL changes, and without one
    // for the mount check below.
    const handleRouteChange = (event?: Event) => {
      const snapshot = gameService.getSnapshot();

      if (
        !window.location.href.includes("visit") &&
        isAwayFromOwnFarm(snapshot)
      ) {
        gameService.send({ type: "END_VISIT" });
        return;
      }

      startVisitFromUrl(gameService, setFromRoute, !!event);
    };

    window.addEventListener("popstate", handleRouteChange);
    window.addEventListener("hashchange", handleRouteChange);
    window.addEventListener("pushstate", handleRouteChange);
    window.addEventListener("replacestate", handleRouteChange);

    // Also check on mount
    handleRouteChange();

    return () => {
      window.removeEventListener("popstate", handleRouteChange);
      window.removeEventListener("hashchange", handleRouteChange);
      window.removeEventListener("pushstate", handleRouteChange);
      window.removeEventListener("replacestate", handleRouteChange);
    };
  }, [gameService?.getSnapshot()?.value]);

  // A link that arrives while the machine is busy (e.g. mid-autosave) can't
  // be started then, and this component doesn't re-render on transitions, so
  // check the URL again whenever the machine settles. END_VISIT is skipped:
  // the Hud sends it before navigating away, while the URL is still /visit.
  useEffect(() => {
    let previous = gameService.getSnapshot();

    const subscription = gameService.subscribe((state) => {
      const history = previous;
      previous = state;

      // Only END_VISIT takes the visitor off a farm they were visiting
      const endedVisit =
        history.context.visitorId !== undefined &&
        state.context.visitorId === undefined;

      // An event that takes no transition hands back the same snapshot
      if (state === history || endedVisit) return;

      // The player left /visit (e.g. pressed Back) while the farm was still
      // loading, so the route handler had no visit to end yet.
      if (
        isAwayFromOwnFarm(state) &&
        history.matches("loadLandToVisit") &&
        !window.location.href.includes("visit")
      ) {
        gameService.send({ type: "END_VISIT" });
        return;
      }

      startVisitFromUrl(gameService, setFromRoute);
    });

    return () => subscription.unsubscribe();
  }, [gameService]);

  const [shortcuts, setShortcuts] =
    useState<InventoryItemName[]>(getShortcuts());
  const [showAnimations, setShowAnimations] = useState<boolean>(
    getShowAnimationsSetting(),
  );
  const [enableQuickSelect, setEnableQuickSelect] = useState<boolean>(
    getEnableQuickSelectSetting(),
  );
  const [showFullMoonSeedsInQuickSelect, setShowFullMoonSeedsInQuickSelect] =
    useState<boolean>(getShowFullMoonSeedsInQuickSelectSetting());
  const [showTimers, setShowTimers] = useState<boolean>(getShowTimersSetting());
  const [wanderingFarmHands, setWanderingFarmHands] = useState<boolean>(
    getWanderingFarmHandsSetting,
  );
  const [gpuAcceleration, setGpuAcceleration] = useState<boolean>(
    getGpuAccelerationSetting,
  );

  const shortcutItem = useCallback((item: InventoryItemName) => {
    const originalShortcuts = getShortcuts();
    const originalSelectedItem =
      originalShortcuts.length > 0 ? originalShortcuts[0] : undefined;

    // skip shortcut logic if selected item is the same
    // to avoid unnecessary rerenders for components using useContext(Context)
    if (originalSelectedItem === item) return;

    const items = cacheShortcuts(item);

    setShortcuts(items);
  }, []);

  const shortcutItems = useCallback(
    (
      items: InventoryItemName[],
      options?: {
        activateFirst?: boolean;
      },
    ) => {
      if (items.length === 0) return;

      const newShortcuts = cacheShortcutItems(items, options);

      setShortcuts(newShortcuts);
    },
    [],
  );

  const removeShortcut = useCallback((item: InventoryItemName) => {
    setShortcuts(removeShortcutFromCache(item));
  }, []);

  const toggleAnimations = () => {
    const newValue = !showAnimations;

    setShowAnimations(newValue);
    cacheShowAnimationsSetting(newValue);
  };

  const toggleQuickSelect = () => {
    const newValue = !enableQuickSelect;

    setEnableQuickSelect(newValue);
    cacheEnableQuickSelectSetting(newValue);
  };

  const toggleFullMoonSeedsInQuickSelect = () => {
    const newValue = !showFullMoonSeedsInQuickSelect;

    setShowFullMoonSeedsInQuickSelect(newValue);
    cacheShowFullMoonSeedsInQuickSelectSetting(newValue);
  };

  const toggleTimers = () => {
    const newValue = !showTimers;

    setShowTimers(newValue);
    cacheShowTimersSetting(newValue);
  };

  const toggleWanderingFarmHands = () => {
    const newValue = !wanderingFarmHands;

    setWanderingFarmHands(newValue);
    cacheWanderingFarmHandsSetting(newValue);
  };

  const toggleGpuAcceleration = () => {
    const newValue = !gpuAcceleration;

    setGpuAcceleration(newValue);
    cacheGpuAccelerationSetting(newValue);
  };

  const selectedItem = shortcuts.length > 0 ? shortcuts[0] : undefined;

  return (
    <Context.Provider
      value={{
        shortcutItem,
        shortcutItems,
        removeShortcut,
        shortcuts,
        selectedItem,
        gameService,
        showAnimations,
        toggleAnimations,
        enableQuickSelect,
        toggleQuickSelect,
        showFullMoonSeedsInQuickSelect,
        toggleFullMoonSeedsInQuickSelect,
        showTimers,
        toggleTimers,
        wanderingFarmHands,
        toggleWanderingFarmHands,
        gpuAcceleration,
        toggleGpuAcceleration,
        fromRoute,
        setFromRoute,
      }}
    >
      {children}
    </Context.Provider>
  );
};

export const useGame = () => {
  const context = React.useContext(Context);
  const gameState = useSelector(context.gameService, _gameMachineState);

  if (!context) {
    throw new Error("useAuth must be used within an GameProvider");
  }

  return { gameState, gameService: context.gameService };
};
