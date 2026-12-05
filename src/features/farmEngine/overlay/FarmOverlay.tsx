import React, { createContext, useContext, useEffect, useRef } from "react";
import type { AnchorRegistry, ScreenRect } from "../bridge/anchors";
import { useWorldAnchor } from "../bridge/useWorldAnchor";
import {
  PAN_DEAD_ZONE_CSS_PX,
  type FarmCameraController,
} from "../core/camera";

/**
 * The DOM layer above the canvas where in-world micro-UI lives — popovers,
 * progress bars, floating text. Everything inside is React, positioned by
 * world anchors the Phaser side registers, so the existing component library
 * (TimerPopover, ProgressBar, Panel) renders pixel-identical over the canvas.
 *
 * The layer itself is pointer-transparent; anchored children opt back in with
 * pointer-events-auto only when they're genuinely interactive.
 */

const AnchorContext = createContext<AnchorRegistry | undefined>(undefined);

export const useAnchorRegistry = (): AnchorRegistry => {
  const registry = useContext(AnchorContext);
  if (!registry) {
    throw new Error("useAnchorRegistry must be used inside FarmOverlay");
  }
  return registry;
};

export const FarmOverlay: React.FC<
  React.PropsWithChildren<{
    registry: AnchorRegistry;
    /** The surface's camera, for gestures that start on overlay DOM. */
    getCamera?: () => FarmCameraController | undefined;
  }>
> = ({ registry, getCamera, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  useOverlayGestures(ref, getCamera);
  return (
    <AnchorContext.Provider value={registry}>
      <div
        ref={ref}
        className="absolute inset-0 overflow-hidden pointer-events-none"
      >
        {children}
      </div>
    </AnchorContext.Provider>
  );
};

/** Inside a scrollable box, a wheel scrolls the box, as in the DOM. */
const scrollsItself = (target: EventTarget | null, root: HTMLElement) => {
  let node = target instanceof Element ? target : null;
  while (node && node !== root) {
    const style = getComputedStyle(node);
    const scrollY =
      /(auto|scroll)/.test(style.overflowY) &&
      node.scrollHeight > node.clientHeight;
    const scrollX =
      /(auto|scroll)/.test(style.overflowX) &&
      node.scrollWidth > node.clientWidth;
    if (scrollX || scrollY) return true;
    node = node.parentElement;
  }
  return false;
};

/** [ScrollContainer ignoreElements] children that opt out of drag-scroll. */
const ignoresDrag = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest("[data-prevent-drag-scroll], input, textarea, select");

/**
 * [Interior.tsx / Land.tsx ScrollContainer] the DOM farm's drag-scroll and
 * wheel covered every child, so a pan or zoom starting on a stair button, a
 * pet disc or a popover still moved the board. Overlay DOM sits above the
 * canvas, so those gestures never reach Phaser: forward them to the camera.
 * A drag that pans swallows the click at its end, as drag-scroll does.
 */
function useOverlayGestures(
  ref: React.RefObject<HTMLDivElement | null>,
  getCamera: (() => FarmCameraController | undefined) | undefined,
) {
  useEffect(() => {
    const root = ref.current;
    if (!root || !getCamera) return;

    const canvasPoint = (clientX: number, clientY: number) => {
      const box = root.getBoundingClientRect();
      return { x: clientX - box.left, y: clientY - box.top };
    };

    const onWheel = (event: WheelEvent) => {
      if (scrollsItself(event.target, root)) return;
      const camera = getCamera();
      if (!camera) return;
      const point = canvasPoint(event.clientX, event.clientY);
      camera.domWheel(event, point.x, point.y);
    };

    // One drag at a time: the mouse, or the first finger.
    let drag:
      | {
          x: number;
          y: number;
          startX: number;
          startY: number;
          panning: boolean;
        }
      | undefined;
    let pinch: { distance: number; zoom: number } | undefined;

    const swallowNextClick = () => {
      const swallow = (event: MouseEvent) => {
        event.stopPropagation();
        event.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      // A pan that ends off the element sends no click: drop the trap.
      setTimeout(
        () => window.removeEventListener("click", swallow, { capture: true }),
        0,
      );
    };

    const moveTo = (x: number, y: number) => {
      if (!drag) return;
      if (!drag.panning) {
        const travelled = Math.hypot(x - drag.startX, y - drag.startY);
        if (travelled < PAN_DEAD_ZONE_CSS_PX) return;
        drag.panning = true;
      }
      getCamera()?.domPan(x - drag.x, y - drag.y);
      drag.x = x;
      drag.y = y;
    };
    const endDrag = () => {
      if (drag?.panning) swallowNextClick();
      drag = undefined;
    };

    const onMouseDown = (event: MouseEvent) => {
      // [react-indiana-drag-scroll buttons={[0]}]
      if (event.button !== 0 || ignoresDrag(event.target)) return;
      const { clientX: x, clientY: y } = event;
      drag = { x, y, startX: x, startY: y, panning: false };
      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);
    };
    const onMouseMove = (event: MouseEvent) =>
      moveTo(event.clientX, event.clientY);
    const onMouseUp = () => {
      endDrag();
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    const fingerDistance = (touches: TouchList) =>
      Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY,
      );
    const onTouchStart = (event: TouchEvent) => {
      if (ignoresDrag(event.target)) return;
      const camera = getCamera();
      if (!camera) return;
      if (event.touches.length >= 2) {
        drag = undefined;
        pinch = {
          distance: fingerDistance(event.touches),
          zoom: camera.getUserZoom(),
        };
        return;
      }
      const { clientX: x, clientY: y } = event.touches[0];
      drag = { x, y, startX: x, startY: y, panning: false };
    };
    const onTouchMove = (event: TouchEvent) => {
      if (pinch && event.touches.length >= 2) {
        if (pinch.distance > 0) {
          getCamera()?.domPinch(
            pinch.zoom,
            fingerDistance(event.touches) / pinch.distance,
          );
        }
        return;
      }
      const touch = event.touches[0];
      if (touch) moveTo(touch.clientX, touch.clientY);
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinch = undefined;
      if (event.touches.length === 0) endDrag();
    };

    // Overlay children are the targets; the root only sees them bubble.
    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("mousedown", onMouseDown);
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("touchmove", onTouchMove, { passive: true });
    root.addEventListener("touchend", onTouchEnd);
    root.addEventListener("touchcancel", onTouchEnd);
    return () => {
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("mousedown", onMouseDown);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("touchmove", onTouchMove);
      root.removeEventListener("touchend", onTouchEnd);
      root.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [ref, getCamera]);
}

/**
 * Positions its children over the world anchor with the given id. Renders
 * nothing while the anchor is missing or off-screen. Children fill the
 * anchor's screen box; centre or offset within it via normal CSS.
 */
export const WorldAnchored: React.FC<
  React.PropsWithChildren<{ anchorId: string; className?: string }>
> = ({ anchorId, className, children }) => {
  const rect = useWorldAnchor(anchorId);

  if (!rect || !rect.visible) return null;

  return (
    <div
      className={className}
      style={{
        position: "absolute",
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      }}
    >
      {children}
    </div>
  );
};

/**
 * Renders `render(rect)` while the anchor is on screen (or, with
 * `keepMounted`, while it exists). Only this component
 * follows the camera: the host that owns the chrome (its selectors, clocks,
 * modals) does not re-render on every pan frame. Elements the host builds
 * and passes through stay the same objects, so React skips them too.
 */
export const AnchorRender: React.FC<{
  anchorId: string;
  render: (rect: ScreenRect) => React.ReactNode;
  /**
   * Stay mounted while the anchor is off screen (the overlay clips it), so
   * state and modals inside survive a pan, as their DOM node's do.
   */
  keepMounted?: boolean;
}> = ({ anchorId, render, keepMounted = false }) => {
  const rect = useWorldAnchor(anchorId);
  if (!rect || (!rect.visible && !keepMounted)) return null;
  return <>{render(rect)}</>;
};
