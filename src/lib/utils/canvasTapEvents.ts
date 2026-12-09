/**
 * Mouse events the farm canvas re-sends for a touch tap [farmEngine
 * core/touchCompat.ts]. Kept dependency-free so non-engine code can tell
 * them apart from other events without loading the engine.
 */
export const canvasTapEvents = new WeakSet<Event>();
