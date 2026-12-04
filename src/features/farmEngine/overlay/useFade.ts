import { useEffect, useState } from "react";

/**
 * The DOM farm's hover popovers stay mounted and fade between opacity-0 and
 * opacity-100: TimerPopover/TimeLeftPanel over Tailwind's default 150ms,
 * InfoPopover over 200ms. Unmounting waits for the longer one.
 */
export const FADE_MS = 200;

/**
 * The overlay mounts a hover popover only while its node is hovered. To fade
 * like the DOM's always-mounted popover, this keeps the last hovered value
 * for one fade after the hover ends, and says whether it is still hovered.
 */
export function useLingering<T>(value: T | undefined): {
  value: T | undefined;
  active: boolean;
} {
  const [last, setLast] = useState<T | undefined>(value);

  useEffect(() => {
    if (value !== undefined) {
      setLast(value);
      return;
    }
    const timer = setTimeout(() => setLast(undefined), FADE_MS);
    return () => clearTimeout(timer);
  }, [value]);

  return {
    value: value ?? last,
    active: value !== undefined,
  };
}

/**
 * `show`, delayed by a frame on the way in, so a popover that mounts already
 * wanting to be visible first paints at opacity 0 and the CSS transition runs.
 */
export function useFadeIn(show: boolean): boolean {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!show) {
      setShown(false);
      return;
    }
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setShown(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [show]);

  return show && shown;
}
