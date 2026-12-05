import { PAN_DEAD_ZONE_CSS_PX } from "./camera";

/**
 * Restore the browser's compatibility mouse events for taps on the canvas.
 *
 * Phaser's touch manager calls preventDefault on the canvas's touchstart and
 * touchend, which also cancels the mousedown / mouseup / click a browser
 * sends after a tap. The DOM farm never prevented them, so the app's
 * "outside click" closers (QuickSelect, the Feed, dropdowns, the overlap
 * menu) listen for document mousedown/click and closed on a tap anywhere on
 * the farm. On the canvas they never heard one, so on phones those pickers
 * stayed open over the world.
 *
 * A tap (one finger, no travel past the pan dead zone) re-sends the three
 * events on the document, as the browser would. A drag or pinch sends none,
 * like native scrolling. They run before Phaser handles the touchend
 * (capture listener at the target), so a picker the tap itself opens is
 * not closed by its own tap — the same order the browser uses (the compat
 * events and the click handler both follow touchend there, closers first).
 * Dispatched on the document, they never reach Phaser's canvas listeners.
 */
/** The compat events re-sent for canvas taps (see below). */
const canvasTapEvents = new WeakSet<Event>();

/**
 * Whether a document-level mouse event came from the canvas: a real event
 * on it, or the compat copy of a canvas tap. The copies are dispatched on
 * the document, so "outside the canvas" checks must not read them as
 * presses elsewhere (that reset a tree's hit count on every tap).
 */
export function isCanvasEvent(event: Event, canvas: HTMLCanvasElement) {
  return event.target === canvas || canvasTapEvents.has(event);
}

/** Whether `event` is the compat copy of a canvas tap (see above). */
export function isCanvasTapEvent(event: Event) {
  return canvasTapEvents.has(event);
}

export function installTouchCompatMouse(canvas: HTMLCanvasElement) {
  let start: { id: number; x: number; y: number } | undefined;
  let multi = false;

  const onTouchStart = (event: TouchEvent) => {
    if (event.touches.length > 1) {
      multi = true;
      start = undefined;
      return;
    }
    multi = false;
    const touch = event.changedTouches[0];
    start = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
  };

  const onTouchEnd = (event: TouchEvent) => {
    const began = start;
    start = undefined;
    if (!began || multi || event.touches.length > 0) return;
    const touch = Array.from(event.changedTouches).find(
      (changed) => changed.identifier === began.id,
    );
    if (!touch) return;
    const travelled = Math.hypot(
      touch.clientX - began.x,
      touch.clientY - began.y,
    );
    if (travelled > PAN_DEAD_ZONE_CSS_PX) return;
    const init: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      clientX: touch.clientX,
      clientY: touch.clientY,
      screenX: touch.screenX,
      screenY: touch.screenY,
      button: 0,
      view: window,
    };
    const send = (event: MouseEvent) => {
      canvasTapEvents.add(event);
      document.dispatchEvent(event);
    };
    send(new MouseEvent("mousedown", { ...init, buttons: 1 }));
    send(new MouseEvent("mouseup", init));
    send(new MouseEvent("click", { ...init, detail: 1 }));
  };

  const onTouchCancel = () => {
    start = undefined;
  };

  canvas.addEventListener("touchstart", onTouchStart, {
    capture: true,
    passive: true,
  });
  canvas.addEventListener("touchend", onTouchEnd, {
    capture: true,
    passive: true,
  });
  canvas.addEventListener("touchcancel", onTouchCancel, {
    capture: true,
    passive: true,
  });
}
