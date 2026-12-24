import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useLocation, useNavigate } from "react-router";
import { useInterval } from "lib/utils/hooks/useInterval";
import { Balances } from "components/Balances";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import Decimal from "decimal.js-light";
import { PIXEL_SCALE } from "features/game/lib/constants";

import { SUNNYSIDE } from "assets/sunnyside";
import chest from "assets/icons/chest.png";
import shopIcon from "assets/icons/shop.png";
import flipped from "assets/icons/flipped.webp";
import flipIcon from "assets/icons/flip.webp";
import cleanBroom from "assets/icons/clean_broom.webp";
import mapIcon from "assets/icons/map.webp";

import { isMobile } from "mobile-device-detect";

import {
  type LandscapingPlaceable,
  type LandscapingPlaceableType,
  type MachineInterpreter,
  type MachineState,
  placeEvent,
} from "features/game/expansion/placeable/landscapingMachine";
import { PlaceableController } from "features/farming/hud/components/PlaceableController";
import {
  getRemoveAction,
  getSelectedCollectible,
  isCollectible,
  isFlippable,
} from "../collectibles/MovableComponent";
import { RemoveKuebikoModal } from "../collectibles/RemoveKuebikoModal";
import type { PlaceableLocation } from "features/game/types/collectibles";
import { HudContainer } from "components/ui/HudContainer";
import { RemoveHungryCaterpillarModal } from "../collectibles/RemoveHungryCaterpillarModal";
import { useSound } from "lib/utils/hooks/useSound";
import { playActionSound } from "lib/utils/actionSounds";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { RoundButton } from "components/ui/RoundButton";
import {
  CraftDecorationsModal,
  type DecorationsShopTab,
} from "./components/decorations/CraftDecorationsModal";
import { RemoveAllConfirmation } from "../collectibles/RemoveAllConfirmation";
import { LandscapingConfirmation } from "../collectibles/LandscapingConfirmation";
import { ArrangementConflictsPanel } from "./components/ArrangementConflictsPanel";
import {
  commitArrangement,
  isArrangementCommitPending,
  subscribeArrangementCommits,
} from "features/game/actions/arrangementEffects";
import { isSaveInFlight } from "features/game/actions/layoutEffects";
import { SavedLayoutsModal } from "./components/SavedLayoutsModal";
import { useNow } from "lib/utils/hooks/useNow";
import { PET_SHRINES } from "features/game/types/pets";
import { isPetCollectible } from "features/game/events/landExpansion/placeCollectible";
import { getKeys } from "lib/object";
import { Label } from "components/ui/Label";
import { Panel } from "components/ui/Panel";
import { Loading } from "features/auth/components";
import { ITEM_DETAILS } from "features/game/types/images";
import { getChestItems } from "./components/inventory/utils/inventory";
import type { NFTName } from "features/game/events/landExpansion/placeNFT";
import { LandscapingChest } from "./components/LandscapingChest";
import {
  LandscapingQuickPanel,
  type QuickPanelTabId,
} from "./components/LandscapingQuickPanel";
import { InteriorFloorNav } from "features/interior/components/InteriorFloorNav";
import type { MachineState as GameMachineState } from "features/game/lib/gameMachine";
import { hasExperiment } from "features/game/types/experiments";

const compareBalance = (prev: Decimal, next: Decimal) => {
  return prev.eq(next);
};

const compareCoins = (prev: number, next: number) => {
  return prev === next;
};

const compareBlockBucks = (prev: Decimal, next: Decimal) => {
  const previous = prev ?? new Decimal(0);
  const current = next ?? new Decimal(0);
  return previous.eq(current);
};

const selectMovingItem = (state: MachineState) => state.context.moving;
const isIdle = (state: MachineState) => state.matches({ editing: "idle" });
const selectRemovalMode = (state: MachineState) => !!state.context.removalMode;
const selectPlacementDone = (state: MachineState) =>
  !!state.context.placementDone;
/** Carried when a failed floor arrival sends the player back. */
type SurfaceRouteState = { landscapingSaveFailed?: boolean };

/** Where each landscaping surface lives, for sending a player back to one. */
const SURFACE_ROUTES: Record<PlaceableLocation, string> = {
  farm: "/",
  home: "/home",
  petHouse: "/pet-house",
  interior: "/interior",
  level_one: "/level_one",
};
const _gameMachineState = (state: GameMachineState) => state;
const _hasSavedLayouts = (state: GameMachineState) =>
  hasExperiment(state.context.state, "savedLayouts");

const LandscapingHudComponent: React.FC<{ location: PlaceableLocation }> = ({
  location,
}) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);

  // Flush pending actions every minute so the API never receives actions
  // older than its acceptance window.
  useInterval(() => {
    gameService.send({ type: "SAVE" });
  }, 1000 * 60);

  const [showRemoveConfirmation, setShowRemoveConfirmation] = useState(false);
  const [showRemoveAllConfirmation, setShowRemoveAllConfirmation] =
    useState(false);
  const [showDecorations, setShowDecorations] = useState(false);
  const [shopTab, setShopTab] = useState<DecorationsShopTab>("landscaping");
  const [quickPanelTab, setQuickPanelTab] =
    useState<QuickPanelTabId>("decorations");
  const [showSavedLayouts, setShowSavedLayouts] = useState(false);
  const [showDiscardConfirmation, setShowDiscardConfirmation] = useState(false);
  const [showSaveConfirmation, setShowSaveConfirmation] = useState(false);
  const [saving, setSaving] = useState(false);
  // Also set when a failed floor arrival sent the player back here.
  const { pathname, state: routeState } = useLocation() as {
    pathname: string;
    state: SurfaceRouteState | null;
  };
  const [saveFailed, setSaveFailed] = useState(
    () => !!routeState?.landscapingSaveFailed,
  );
  const [quickDragging, setQuickDragging] = useState(false);
  const button = useSound("button");

  // Every placeable surface is a sandbox: edits live in a local draft until Save.
  const isDirty = useSelector(
    gameService,
    (state) => state.context.draftActions.length > 0,
  );
  const conflicts = useSelector(
    gameService,
    (state) => state.context.arrangementConflicts,
  );
  // A live-action flush is mid-flight: leaving now would re-send its actions.
  const saveInFlight = useSelector(gameService, isSaveInFlight);
  // An arrangement commit from any HUD - possibly one on a surface the player
  // has since left - is still pending. Its reply replaces the draft, so no
  // edits are accepted until it lands.
  const commitPending = useSyncExternalStore(
    useCallback(
      (listener: () => void) =>
        subscribeArrangementCommits(gameService, listener),
      [gameService],
    ),
    () => isArrangementCommitPending(gameService),
  );
  // The surface the draft is keyed to (set on LANDSCAPE, re-keyed on a switch).
  const landscapingLocation = useSelector(
    gameService,
    (state) => state.context.landscapingLocation,
  );
  const hasSavedLayouts = useSelector(gameService, _hasSavedLayouts);

  const child = gameService.getSnapshot().children
    .landscaping as MachineInterpreter;

  const balance = useSelector(
    gameService,
    (state) => state.context.state.balance,
    compareBalance,
  );

  const coins = useSelector(
    gameService,
    (state) => state.context.state.coins,
    compareCoins,
  );

  const gems = useSelector(
    gameService,
    (state) => state.context.state.inventory["Gem"] ?? new Decimal(0),
    compareBlockBucks,
  );

  const selectedItem = useSelector(child, selectMovingItem);
  const idle = useSelector(child, isIdle);
  const removalMode = useSelector(child, selectRemovalMode);

  const toggleRemovalMode = () => {
    button.play();
    child.send({ type: "TOGGLE_REMOVAL_MODE" });
  };

  // CANCEL tears the child out of `saving.autosaving`, killing the invoked
  // save before its SAVE_SUCCESS/SAVE_ERROR can come back.
  const cancelBlocked = saving || saveInFlight || commitPending;

  const cancel = () => {
    if (cancelBlocked) return;
    button.play();
    if (isDirty) {
      setShowDiscardConfirmation(true);
      return;
    }
    child.send({ type: "CANCEL" });
  };

  // The tick asks first when there is something to save; a clean draft just
  // leaves landscaping.
  const save = () => {
    if (saving || saveInFlight) return;
    button.play();
    if (isDirty) {
      setShowSaveConfirmation(true);
      return;
    }
    void commitNow();
  };

  // fromPlayer is false for the quick-place auto-save: the drop already
  // played its place sound, so only a failure is heard.
  const commitNow = async (fromPlayer = true) => {
    if (saving || saveInFlight) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      const saved = await commitArrangement(gameService);
      if (!saved) playActionSound("refuse");
      else if (fromPlayer) playActionSound("confirm");
    } catch {
      setSaveFailed(true);
      playActionSound("refuse");
    } finally {
      setSaving(false);
    }
  };

  // Landscaping was opened just to place a purchase or a chest item, and the
  // player is done placing: save it and leave, as if they had pressed the
  // tick, without the confirmation. A conflict or error keeps them here with
  // the usual panel or message.
  const placementDone = useSelector(child, selectPlacementDone);
  useEffect(() => {
    if (!placementDone || saving || saveInFlight) return;
    child.send({ type: "PLACEMENT_SETTLED" });
    void commitNow(false);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [placementDone, saving, saveInFlight]);

  /**
   * Move the draft to another surface. A clean draft is simply re-keyed; a
   * dirty one saves the surface being left first (same overlay as Save) and
   * only reports success when the server accepted it - a conflict keeps the
   * player where they are with the panel showing. "rejected" covers a
   * conflict or a save already running; "failed" is any other error.
   */
  const switchSurface = async (
    next: PlaceableLocation,
  ): Promise<"switched" | "rejected" | "failed"> => {
    if (saving || saveInFlight) return "rejected";
    if (!isDirty) {
      gameService.send({ type: "SURFACE_CHANGED", location: next });
      return "switched";
    }
    setSaving(true);
    setSaveFailed(false);
    try {
      const saved = await commitArrangement(gameService, {
        nextLocation: next,
      });
      return saved ? "switched" : "rejected";
    } catch {
      setSaveFailed(true);
      return "failed";
    } finally {
      setSaving(false);
    }
  };

  // The floor buttons go through switchSurface, but browser back or a typed
  // URL can land the player on another surface with landscaping still
  // active and the draft still keyed to the one they left. Settle it the same
  // way: save that surface, then continue here.
  //
  // This is about how the player arrived, not later changes, so it settles
  // once. Until it has, the saving overlay stays up so nothing is edited on
  // this surface: those edits would be keyed to the surface being left and
  // wiped by its commit. If they arrive mid-save it waits for that save to
  // land rather than giving up. If the save is rejected or fails, they are
  // sent back to the surface the draft belongs to - the same outcome as the
  // floor buttons, which never leave on a failed save - where the conflicts
  // panel, Save and Cancel apply. A conflict is never re-committed.
  //
  // The overlay is never lowered on the way back: the redirect unmounts this
  // HUD, so the surface it lands on takes over. A save error rides along in
  // the route state (see `saveFailed`) for that HUD to show. If the player
  // has already left this surface when the save resolves, nothing happens.
  //
  // Arriving while another HUD's commit is still pending (left a floor, then
  // came straight back) also waits: once it lands, the draft may have been
  // re-keyed to the floor that was left, and is settled back to this one.
  const navigate = useNavigate();
  const [arrivalPending, setArrivalPending] = useState(
    () =>
      isArrangementCommitPending(gameService) ||
      (!!landscapingLocation && landscapingLocation !== location),
  );
  const arrivalStarted = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    // The error flag has been read into `saveFailed`; drop it from history so
    // revisiting this entry later doesn't show a stale error.
    if (routeState?.landscapingSaveFailed) {
      navigate(pathname, { replace: true, state: null });
    }
    return () => {
      mounted.current = false;
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!arrivalPending || arrivalStarted.current) return;
    if (saving || saveInFlight || commitPending) return;
    arrivalStarted.current = true;
    // Read fresh: a commit that just landed may have re-keyed the draft.
    const source = gameService.getSnapshot().context.landscapingLocation;
    if (!source || source === location) {
      // Settles once, after the draft has saved
      // oxlint-disable-next-line react-hooks/set-state-in-effect
      setArrivalPending(false);
      return;
    }
    void switchSurface(location).then((result) => {
      if (!mounted.current) return;
      if (result === "switched") {
        setArrivalPending(false);
        return;
      }
      const state: SurfaceRouteState = {
        landscapingSaveFailed: result === "failed",
      };
      // Replace, so browser Back doesn't return to the surface that just
      // failed and commit the same rejected arrangement again.
      navigate(SURFACE_ROUTES[source], { replace: true, state });
    });
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivalPending, saving, saveInFlight, commitPending]);

  // While a save or a floor arrival is settling, nothing may change the draft:
  // the dimmed overlay blocks clicks, and the placement controller (whose
  // Enter/Escape shortcuts listen on window) is unmounted until it lifts.
  // A finished quick-place session counts too: its save may be waiting for
  // an in-flight autosave, and anything moved meanwhile would be committed
  // without the confirmation.
  const locked = saving || arrivalPending || commitPending || placementDone;
  const gameState = useSelector(gameService, (state) => state.context.state);
  const farmHandIds = getKeys(gameState.farmHands.bumpkins);

  const isShrine =
    selectedItem?.name &&
    (selectedItem.name in PET_SHRINES ||
      selectedItem.name === "Obsidian Shrine");

  const now = useNow({ live: isShrine });
  const selectedCollectible = useSelector(
    gameService,
    getSelectedCollectible(selectedItem?.name, selectedItem?.id, location),
  );

  const removeAction = getRemoveAction(
    selectedItem?.name,
    now,
    selectedCollectible,
    location,
  );

  const showRemove = isMobile && selectedItem && removeAction;

  const showFlip = isMobile && selectedItem && isFlippable(selectedItem.name);

  const remove = () => {
    const action = selectedItem && removeAction;

    if (!action) {
      return;
    }

    if (showRemoveConfirmation) {
      child.send({
        type: "REMOVE",
        event: action,
        id: selectedItem?.id,
        name: selectedItem?.name,
        location,
      });
      setShowRemoveConfirmation(false);
    } else {
      button.play();
      setShowRemoveConfirmation(true);
    }
  };

  const removeAll = () => {
    if (showRemoveAllConfirmation) {
      child.send({ type: "REMOVE_ALL", event: "items.removed", location });
      setShowRemoveAllConfirmation(false);
    } else {
      setShowRemoveAllConfirmation(true);
    }
  };

  const flip = () => {
    if (selectedItem && isFlippable(selectedItem.name)) {
      child.send({
        type: "FLIP",
        id: selectedItem.id,
        name: selectedItem.name,
        location,
      });
    }
  };

  const isFlipped = useSelector(gameService, (state) => {
    if (!selectedItem) return false;

    if (selectedItem.name === "FarmHand") {
      return !!state.context.state.farmHands.bumpkins[selectedItem.id]?.flipped;
    }

    if (selectedItem.name === "Bumpkin") {
      return !!state.context.state.bumpkin?.flipped;
    }

    if (selectedItem.name === "Bud") {
      return !!state.context.state.buds?.[Number(selectedItem.id)]?.flipped;
    }

    if (selectedItem.name === "Pet") {
      return !!state.context.state.pets?.nfts?.[Number(selectedItem.id)]
        ?.flipped;
    }

    if (!isCollectible(selectedItem.name)) return false;
    const name = selectedItem.name;
    const collectibles =
      location === "home"
        ? state.context.state.home.collectibles[name]
        : location === "petHouse" && isPetCollectible(name)
          ? state.context.state.petHouse.pets[name]
          : location === "interior"
            ? state.context.state.interior.ground.collectibles[name]
            : location === "level_one"
              ? state.context.state.interior.level_one?.collectibles[name]
              : state.context.state.collectibles[name];
    return (
      collectibles?.find((collectible) => collectible.id === selectedItem.id)
        ?.flipped ?? false
    );
  });

  return (
    <HudContainer>
      <div className="absolute right-0 top-0 p-2.5">
        <Balances sfl={balance} coins={coins} gems={gems ?? new Decimal(0)} />
      </div>

      {/*
        Floor navigation stays available while landscaping the interior so the
        player can move between floors without leaving edit mode. Each floor is
        its own draft surface, so switching saves the floor being left first
        (see switchSurface). The matching in-world arrows are hidden during
        landscaping (see Interior/LevelOne), so these HUD buttons are the only
        way to switch floors here.
      */}
      {(location === "interior" || location === "level_one") && (
        <div className="absolute bottom-0 p-2.5 left-0 flex flex-col space-y-2.5">
          <InteriorFloorNav
            floor={location === "interior" ? "ground" : "level_one"}
            beforeNavigate={async (to) =>
              (await switchSurface(
                to === "ground" ? "interior" : "level_one",
              )) === "switched" && mounted.current
            }
          />
        </div>
      )}

      {/*
        No farm hand / bumpkin line on the interior surfaces — the Bumpkin and
        each unplaced farm hand are placed from the quick panel's "Farm Hands"
        tab, and equipped from the beds modal (InteriorBedsButton in Hud.tsx).
      */}

      {removalMode && (
        <>
          <div className="absolute left-1/2 -translate-x-1/2 top-2.5 z-50">
            <Label type="danger">{"Removal mode"}</Label>
          </div>
          <div
            className="absolute flex z-50 flex-col"
            style={{
              width: `${PIXEL_SCALE * 22}px`,
              right: `${PIXEL_SCALE * 3}px`,
              top: `${PIXEL_SCALE * 31}px`,
            }}
          >
            <RoundButton className="mb-3.5" onClick={toggleRemovalMode}>
              <img
                src={SUNNYSIDE.icons.cancel}
                className="absolute group-active:translate-y-[2px]"
                style={{
                  top: `${PIXEL_SCALE * 5.5}px`,
                  left: `${PIXEL_SCALE * 5.5}px`,
                  width: `${PIXEL_SCALE * 11}px`,
                }}
              />
            </RoundButton>

            <RoundButton onClick={removeAll}>
              <img
                src={cleanBroom}
                className="absolute group-active:translate-y-[2px]"
                style={{
                  top: `${PIXEL_SCALE * 5}px`,
                  left: `${PIXEL_SCALE * 5}px`,
                  width: `${PIXEL_SCALE * 13}px`,
                }}
              />
            </RoundButton>
          </div>
        </>
      )}

      <>
        {idle && !removalMode && (
          <>
            <div
              className="absolute flex z-50 flex-col"
              style={{
                marginLeft: `${PIXEL_SCALE * 2}px`,
                marginBottom: `${PIXEL_SCALE * 25}px`,
                width: `${PIXEL_SCALE * 22}px`,
                right: `${PIXEL_SCALE * 3}px`,
                top: `${PIXEL_SCALE * 31}px`,
              }}
            >
              <RoundButton
                className="mb-3.5"
                disabled={saving || saveInFlight}
                onClick={save}
              >
                <img
                  src={SUNNYSIDE.icons.confirm}
                  className="absolute group-active:translate-y-[2px]"
                  style={{
                    top: `${PIXEL_SCALE * 5.5}px`,
                    left: `${PIXEL_SCALE * 5.5}px`,
                    width: `${PIXEL_SCALE * 11}px`,
                  }}
                />
              </RoundButton>
              <RoundButton
                className="mb-3.5"
                disabled={cancelBlocked}
                onClick={cancel}
              >
                <img
                  src={SUNNYSIDE.icons.cancel}
                  className="absolute group-active:translate-y-[2px]"
                  style={{
                    top: `${PIXEL_SCALE * 5.5}px`,
                    left: `${PIXEL_SCALE * 5.5}px`,
                    width: `${PIXEL_SCALE * 11}px`,
                  }}
                />
              </RoundButton>
              <Chest
                location={location}
                onPlaceChestItem={(selected) => {
                  child.send({
                    type: "SELECT",
                    action: placeEvent(selected, location),
                    placeable: { name: selected } as LandscapingPlaceableType,
                    multiple: true,
                  });
                }}
                onPlaceNFT={(id, nft) => {
                  child.send({
                    type: "SELECT",
                    action: "nft.placed",
                    placeable: { id, name: nft },
                    location,
                  });
                }}
                onPlaceFarmHand={
                  farmHandIds.length > 0
                    ? (id) => {
                        button.play();
                        child.send({
                          type: "SELECT",
                          placeable: { name: "FarmHand", id },
                          action: "farmHand.placed",
                          requirements: { coins: 0, ingredients: {} },
                        });
                      }
                    : undefined
                }
              />
              {(location === "farm" ||
                location === "home" ||
                location === "interior" ||
                location === "level_one") && (
                <>
                  <RoundButton
                    className="mb-3.5"
                    onClick={() => setShowDecorations(true)}
                  >
                    <img
                      src={shopIcon}
                      className="absolute group-active:translate-y-[2px]"
                      style={{
                        top: `${PIXEL_SCALE * 2}px`,
                        left: `${PIXEL_SCALE * 3.7}px`,
                        width: `${PIXEL_SCALE * 14}px`,
                      }}
                    />
                  </RoundButton>
                  <CraftDecorationsModal
                    show={showDecorations}
                    onHide={() => setShowDecorations(false)}
                    tab={shopTab}
                    onTabChange={setShopTab}
                    onPaintBought={() => setQuickPanelTab("paint")}
                  />
                </>
              )}

              {location === "farm" && hasSavedLayouts && (
                <RoundButton
                  className="mb-3.5"
                  onClick={() => {
                    button.play();
                    setShowSavedLayouts(true);
                  }}
                >
                  <img
                    src={mapIcon}
                    className="absolute group-active:translate-y-[2px]"
                    style={{
                      top: `${PIXEL_SCALE * 5}px`,
                      left: `${PIXEL_SCALE * 5}px`,
                      width: `${PIXEL_SCALE * 13}px`,
                    }}
                  />
                </RoundButton>
              )}

              <RoundButton className="mb-3.5" onClick={toggleRemovalMode}>
                <img
                  src={ITEM_DETAILS["Rusty Shovel"].image}
                  className="absolute group-active:translate-y-[2px]"
                  style={{
                    top: `${PIXEL_SCALE * 4}px`,
                    left: `${PIXEL_SCALE * 4}px`,
                    width: `${PIXEL_SCALE * 14}px`,
                  }}
                />
              </RoundButton>

              {/* {farmHandIds.length > 0 && (
                <>
                  {farmHandIds.map((id) => (
                    <RoundButton
                      key={id}
                      className="mb-3.5"
                      onClick={() => {
                        button.play();
                        child.send("SELECT", {
                          placeable: { name: "FarmHand", id },
                          action: "farmHand.placed",
                          requirements: { coins: 0, ingredients: {} },
                        });
                      }}
                    >
                      <img
                        src={SUNNYSIDE.achievement.farmHand}
                        className="absolute group-active:translate-y-[2px]"
                        style={{
                          top: `${PIXEL_SCALE * 3}px`,
                          left: `${PIXEL_SCALE * 3}px`,
                          width: `${PIXEL_SCALE * 16}px`,
                        }}
                      />
                    </RoundButton>
                  ))}
                </>
              )} */}
            </div>
          </>
        )}
      </>

      {showFlip && (
        <div
          className="absolute flex z-50 flex-col"
          style={{
            marginRight: `${PIXEL_SCALE * 2}px`,
            width: `${PIXEL_SCALE * 22}px`,
            left: `${PIXEL_SCALE * 3.5}px`,
            bottom: `${PIXEL_SCALE * 5}px`,
          }}
          onClick={flip}
        >
          <div
            className="absolute"
            style={{
              bottom: `${PIXEL_SCALE * 24}px`,
              left: `${PIXEL_SCALE * 2.5}px`,
            }}
          >
            <Label type="default">{t("flip.mobile.label")}</Label>
          </div>
          <img className="w-full" src={SUNNYSIDE.icons.disc} />
          {isFlipped ? (
            <img
              className="absolute"
              src={flipped}
              style={{
                width: `${PIXEL_SCALE * 14}px`,
                right: `${PIXEL_SCALE * 4}px`,
                top: `${PIXEL_SCALE * 4.5}px`,
              }}
            />
          ) : (
            <img
              className="absolute"
              src={flipIcon}
              style={{
                width: `${PIXEL_SCALE * 15}px`,
                right: `${PIXEL_SCALE * 3.5}px`,
                top: `${PIXEL_SCALE * 4.5}px`,
              }}
            />
          )}
        </div>
      )}

      {showRemoveConfirmation && selectedItem?.name === "Kuebiko" && (
        <RemoveKuebikoModal
          onClose={() => setShowRemoveConfirmation(false)}
          onRemove={() => remove()}
        />
      )}
      {showRemoveConfirmation &&
        selectedItem?.name === "Hungry Caterpillar" && (
          <RemoveHungryCaterpillarModal
            onClose={() => setShowRemoveConfirmation(false)}
            onRemove={() => remove()}
          />
        )}
      {showRemoveAllConfirmation && (
        <RemoveAllConfirmation
          onClose={() => setShowRemoveAllConfirmation(false)}
          onRemove={() => removeAll()}
          location={location}
        />
      )}
      {showSavedLayouts && (
        <SavedLayoutsModal
          show={showSavedLayouts}
          onHide={() => setShowSavedLayouts(false)}
        />
      )}
      {showDiscardConfirmation && (
        <LandscapingConfirmation
          mode="discard"
          confirmDisabled={cancelBlocked}
          onClose={() => setShowDiscardConfirmation(false)}
          onConfirm={() => {
            // An autosave can start while this modal sits open, so re-run the
            // guard here too - the one in cancel() only covers the moment the
            // tick was pressed. Holding the modal open leaves the child in
            // saving.autosaving until the save lands.
            if (cancelBlocked) return;
            setShowDiscardConfirmation(false);
            child.send({ type: "CANCEL" });
          }}
        />
      )}
      {showSaveConfirmation && (
        <LandscapingConfirmation
          mode="save"
          onClose={() => setShowSaveConfirmation(false)}
          onConfirm={() => {
            setShowSaveConfirmation(false);
            void commitNow();
          }}
        />
      )}
      {conflicts && conflicts.length > 0 && (
        <ArrangementConflictsPanel
          conflicts={conflicts}
          onDismiss={() =>
            gameService.send({ type: "ARRANGEMENT_REJECTED", conflicts: [] })
          }
        />
      )}
      {saveFailed && (
        <div className="absolute left-1/2 -translate-x-1/2 top-2.5 z-50">
          <Label type="danger">{t("landscaping.saveFailed")}</Label>
        </div>
      )}
      {/*
        The commit is one server round trip; without immediate feedback the
        tick feels dead for the ~1s it takes. Dim the screen and block input
        until the response (success, conflicts, or failure) arrives.
      */}
      {locked && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50">
          <Panel>
            <Loading text={t("landscaping.saving")} />
          </Panel>
        </div>
      )}
      {showRemove && (
        <div
          className="absolute flex z-50 flex-col"
          style={{
            marginLeft: `${PIXEL_SCALE * 2}px`,
            width: `${PIXEL_SCALE * 22}px`,
            right: `${PIXEL_SCALE * 3}px`,
            bottom: `${PIXEL_SCALE * 6}px`,
          }}
        >
          <div
            className="absolute"
            style={{
              bottom: `${PIXEL_SCALE * 23}px`,
              right: `${PIXEL_SCALE * -2}px`,
            }}
          >
            <Label type="danger">{t("remove")}</Label>
          </div>

          <RoundButton onClick={remove}>
            {showRemoveConfirmation ? (
              <img
                className="absolute group-active:translate-y-[2px]"
                src={SUNNYSIDE.icons.confirm}
                style={{
                  width: `${PIXEL_SCALE * 12}px`,
                  right: `${PIXEL_SCALE * 4.5}px`,
                  top: `${PIXEL_SCALE * 5}px`,
                }}
              />
            ) : (
              <>
                <img
                  className="absolute group-active:translate-y-[2px]"
                  src={ITEM_DETAILS["Rusty Shovel"].image}
                  style={{
                    width: `${PIXEL_SCALE * 14}px`,
                    right: `${PIXEL_SCALE * 4.5}px`,
                    top: `${PIXEL_SCALE * 4.5}px`,
                  }}
                />
              </>
            )}
          </RoundButton>
        </div>
      )}

      {!removalMode && (
        <LandscapingQuickPanel
          location={location}
          onQuickDragChange={setQuickDragging}
          activeTab={quickPanelTab}
          onTabChange={setQuickPanelTab}
          onBuyPaint={() => {
            setShopTab("paint");
            setShowDecorations(true);
          }}
        />
      )}

      {!removalMode && !quickDragging && !locked && (
        <PlaceableController location={location} />
      )}
    </HudContainer>
  );
};

const Chest: React.FC<{
  location: PlaceableLocation;
  onPlaceChestItem: (item: LandscapingPlaceable) => void;
  onPlaceNFT: (id: string, nft: NFTName) => void;
  onPlaceFarmHand?: (id: string) => void;
}> = ({ location, onPlaceChestItem, onPlaceNFT, onPlaceFarmHand }) => {
  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);
  const [showChest, setShowChest] = useState(false);
  const chestItems = getChestItems(gameState.context.state);

  return (
    <>
      <RoundButton className="mb-4" onClick={() => setShowChest(true)}>
        <img
          src={chest}
          className="absolute group-active:translate-y-[2px]"
          style={{
            top: `${PIXEL_SCALE * 5}px`,
            left: `${PIXEL_SCALE * 5}px`,
            width: `${PIXEL_SCALE * 12}px`,
          }}
        />
        <Label
          type="default"
          className="text-xxs absolute -top-1.5 -right-0.5 group-active:translate-y-[2px]"
          style={{ padding: "0 2.5", height: "24px" }}
        >
          {getKeys(chestItems).reduce(
            (acc, key) => acc + (chestItems[key]?.toNumber() ?? 0),
            0,
          )}
        </Label>
      </RoundButton>

      <LandscapingChest
        state={gameState.context.state}
        onHide={() => setShowChest(false)}
        show={showChest}
        onPlace={onPlaceChestItem}
        onPlaceNFT={onPlaceNFT}
        onPlaceFarmHand={onPlaceFarmHand}
        location={location}
      />
    </>
  );
};

export const LandscapingHud = React.memo(LandscapingHudComponent);
