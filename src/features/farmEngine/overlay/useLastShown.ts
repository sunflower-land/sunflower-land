import { useRef } from "react";

/**
 * The value a fading Transition keeps showing while it leaves: the last
 * non-null one, so the exit animates the content that was on screen.
 */
export function useLastShown<T>(value: T | null): T | null {
  const last = useRef(value);
  if (value) last.current = value;
  return last.current;
}
