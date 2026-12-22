import { InnerPanel } from "components/ui/Panel";
import { getBudImage } from "lib/buds/types";
import type { OverlapMenuRequest } from "../bridge/GameBridge";
import React, {
  useEffect,
  useState,
  useRef,
  useSyncExternalStore,
} from "react";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { GHOST_ANCHOR } from "../landscaping/LandscapingController";

import { SUNNYSIDE } from "assets/sunnyside";
import { ITEM_DETAILS } from "features/game/types/images";
import { playActionSound } from "lib/utils/actionSounds";
import { getPetImage } from "features/island/pets/lib/petShared";
import type { GameBridge } from "../bridge/GameBridge";
import { useWorldAnchor } from "../bridge/useWorldAnchor";
import { isCanvasTapEvent } from "../core/touchCompat";

/**
 * What's left of landscaping's React surface: the same-tile disambiguation
 * picker, which the architecture doc keeps as an anchored overlay because
 * it's a menu rather than world furniture.
 *
 * The selected-item controls (flip / pixel-perfect / remove discs and the
 * nudge arrows) moved to the game layer — landscaping/SelectionControls.ts.
 */

/** [MovableComponent] the row icon for each kind of placement. */
const choiceImage = (choice: { id: string; name: string }) => {
  switch (choice.name) {
    case "Pet":
      return getPetImage("happy", Number(choice.id));
    case "Bud":
      return getBudImage(Number(choice.id));
    case "FarmHand":
      return SUNNYSIDE.achievement.farmHand;
    case "Bumpkin":
      return SUNNYSIDE.npcs.bumpkin;
    default:
      return (
        (ITEM_DETAILS as Partial<Record<string, { image: string }>>)[
          choice.name
        ]?.image ?? SUNNYSIDE.icons.expression_confused
      );
  }
};

/**
 * [MovableComponent] same-tile disambiguation picker. Mounted only while a
 * request is open, so its anchor subscription (and the per-pan reprojection
 * that comes with it) goes away with it [P4-082].
 */
const OverlapMenuPanel: React.FC<{
  bridge: GameBridge;
  request: NonNullable<OverlapMenuRequest>;
}> = ({ bridge, request }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      // Presses on the map close it from the engine [LandscapingController
      // onPointerDown]: a touch tap's late compat mousedown on the canvas
      // would otherwise close the picker that very tap opened.
      if (event.target instanceof HTMLCanvasElement) return;
      if (isCanvasTapEvent(event)) return;
      if (ref.current && !ref.current.contains(event.target as Node)) {
        bridge.overlapMenu.set(null);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [bridge]);
  const rect = useWorldAnchor(request.anchorId);
  if (!rect?.visible) return null;

  // The DOM menu lives inside the zoomed map: CSS px per world px, and the
  // menu's own scale against the map's base PIXEL_SCALE.
  const perWorldPx = rect.width / Math.max(1, request.worldWidth);
  const scale = perWorldPx / PIXEL_SCALE;

  return (
    <div
      ref={ref}
      className="absolute pointer-events-auto z-20"
      style={{
        // left: 18, top: -12 (source px) from the item's top-left.
        left: `${rect.left + 18 * perWorldPx}px`,
        top: `${rect.top - 12 * perWorldPx}px`,
        minWidth: `${PIXEL_SCALE * 60}px`,
        transform: `scale(${scale})`,
        transformOrigin: "top left",
      }}
    >
      <InnerPanel>
        {request.choices.map((choice) => (
          <div
            key={`${choice.name}-${choice.id}`}
            className="flex items-center gap-1 px-2 py-1 hover:brightness-90 cursor-pointer"
            // [MovableComponent] picks on mousedown, and stops it so the
            // page's outside-press handlers never see it.
            onMouseDown={(event) => {
              event.stopPropagation();
              event.preventDefault();
              bridge.overlapMenu.set(null);
              bridge.landscaping.send({
                type: "MOVE",
                name: choice.name as never,
                id: choice.id,
              });
              playActionSound("pickup_item");
            }}
          >
            <img src={choiceImage(choice)} className="h-4 w-4" />
            <span className="text-xxs">{choice.name}</span>
          </div>
        ))}
      </InnerPanel>
    </div>
  );
};

const OverlapMenu: React.FC<{ bridge: GameBridge }> = ({ bridge }) => {
  const [request, setRequest] = useState<OverlapMenuRequest>(
    bridge.overlapMenu.get(),
  );
  useEffect(() => bridge.overlapMenu.subscribe(setRequest), [bridge]);
  if (!request) return null;
  return <OverlapMenuPanel bridge={bridge} request={request} />;
};

/**
 * [Placeable.tsx] the new-item ghost's chrome: the "Drag me" hint above it
 * until the first move, and the "Pixel perfect" label below it while that
 * mode is on. Laid out in the DOM's board px and scaled with the zoom.
 */
const GhostChrome: React.FC<{ bridge: GameBridge }> = ({ bridge }) => {
  const { t } = useAppTranslation();
  const chrome = useSyncExternalStore(
    (onChange) => bridge.ghostChrome.subscribe(onChange),
    () => bridge.ghostChrome.get(),
  );
  const rect = useWorldAnchor(GHOST_ANCHOR);
  if (!chrome || !rect?.visible) return null;
  if (!chrome.hint && !chrome.pixelPerfect) return null;
  const boardWidth = chrome.width * PIXEL_SCALE;

  return (
    <div
      className="absolute pointer-events-none"
      style={{
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: 0,
        height: 0,
        transform: `scale(${rect.width / boardWidth})`,
        transformOrigin: "0 0",
      }}
    >
      <div
        className="absolute flex flex-col items-center"
        style={{
          width: `${boardWidth}px`,
          height: `${(rect.height / rect.width) * boardWidth}px`,
        }}
      >
        {chrome.hint && (
          <div
            className="flex absolute pointer-events-none z-50 bg-[#000000af] p-1 rounded w-max"
            style={{ top: "-35px" }}
          >
            <img src={SUNNYSIDE.icons.drag} className="h-6 mr-2" />
            <span className="text-white text-sm">
              {chrome.paint ? t("landscape.tapToPaint") : t("landscape.dragMe")}
            </span>
          </div>
        )}
        {chrome.pixelPerfect && (
          <div
            className="flex absolute pointer-events-none z-50 bg-[#000000af] px-1.5 py-0.5 rounded w-max"
            style={{ bottom: "-24px" }}
          >
            <span className="text-white text-xs">{"Pixel perfect"}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export const LandscapingUI: React.FC<{ bridge: GameBridge }> = ({ bridge }) => (
  <>
    <OverlapMenu bridge={bridge} />
    <GhostChrome bridge={bridge} />
  </>
);
