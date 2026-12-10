import { useState } from "react";

/**
 * The value a fading Transition keeps showing while it leaves: the last
 * non-null one, so the exit animates the content that was on screen.
 */
export function useLastShown<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  // Adjusting state while rendering: React re-renders before painting.
  if (value && value !== last) setLast(value);
  return value ?? last;
}
