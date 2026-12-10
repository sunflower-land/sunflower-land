import { canvasTapEvents } from "lib/utils/canvasTapEvents";

let count = 0;
let initialized = false;

function record(event: MouseEvent) {
  // The farm canvas re-sends a tap as a click; the tap itself was the input.
  if (!event.isTrusted && !canvasTapEvents.has(event)) count++;
}

export function initInteractionMetrics() {
  if (initialized) return;
  initialized = true;
  document.addEventListener("click", record, { passive: true });
}

export function flushMetrics(): { count: number } | undefined {
  if (count === 0) return undefined;
  const result = { count: count };
  count = 0;
  return result;
}
