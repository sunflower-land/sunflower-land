/**
 * Drive the canvas from pen pointer events.
 *
 * Phaser 3 listens to mouse and touch events only, and a pen reaches it
 * through neither reliably. A screen tablet (a pen display you draw on) is
 * "direct" pen input: Chrome on Windows routes it like a finger, so its
 * compatibility mouse events come only for a tap, never during a drag, and
 * its touch events reach Phaser only on devices that also have a
 * touchscreen. Taps worked, but pen drags never panned the farm (player
 * report). A pen that moves the cursor like a mouse still sent mouse events.
 *
 * So every pen press goes one way: cancelling the pen's pointerdown stops
 * the browser's own compatibility mouse events for that press (its click
 * still follows), and the pen's pointer events are re-sent on the canvas as
 * mouse events. Phaser treats the pen as a mouse, and document-level
 * "outside click" closers still hear the mousedown. Stylus touch events on
 * the canvas are dropped, so a pen is never also a Phaser touch pointer.
 */
export function installPenInput(canvas: HTMLCanvasElement) {
  let activePen: number | undefined;
  let lastPressType: string | undefined;
  const penTouchIds = new Set<number>();

  const resend = (type: string, event: PointerEvent, buttons: number) => {
    canvas.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        clientX: event.clientX,
        clientY: event.clientY,
        screenX: event.screenX,
        screenY: event.screenY,
        button: type === "mousemove" ? 0 : Math.max(event.button, 0),
        buttons,
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
      }),
    );
  };

  const onPointerDown = (event: PointerEvent) => {
    lastPressType = event.pointerType;
    if (event.pointerType !== "pen" || activePen !== undefined) return;
    activePen = event.pointerId;
    event.preventDefault();
    resend("mousedown", event, event.buttons);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerId !== activePen) return;
    resend("mousemove", event, event.buttons);
  };

  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== activePen) return;
    activePen = undefined;
    resend("mouseup", event, event.buttons);
  };

  // With the pointer captured on the canvas, moves and the release land on
  // it even when the pen leaves the farm mid-drag.
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);

  // Window capture runs before Phaser's touch listeners and the tap
  // compatibility shim (touchCompat), both on the canvas.
  const dropStylusTouch = (event: TouchEvent) => {
    if (event.target !== canvas) return;
    const touches = Array.from(event.changedTouches);
    if (touches.length === 0) return;
    // Chrome has no touchType. A press fires pointerdown before touchstart, so
    // a touch starting right after a pen's pointerdown is that pen's.
    if (event.type === "touchstart" && lastPressType === "pen") {
      touches.forEach((touch) => penTouchIds.add(touch.identifier));
    }
    // touchType is Safari only, and missing from the TS DOM types.
    const isStylus = (touch: Touch) =>
      penTouchIds.has(touch.identifier) ||
      (touch as Touch & { touchType?: string }).touchType === "stylus";
    if (touches.every(isStylus)) {
      event.stopImmediatePropagation();
    }
    if (event.type === "touchend" || event.type === "touchcancel") {
      touches.forEach((touch) => penTouchIds.delete(touch.identifier));
    }
  };
  for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
    window.addEventListener(type, dropStylusTouch as EventListener, {
      capture: true,
      passive: true,
    });
  }
}
