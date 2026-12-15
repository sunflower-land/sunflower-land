import { useNow } from "lib/utils/hooks/useNow";
import {
  computeReadyAt,
  workAccruedAt,
  type BoostWindow,
} from "./boostWindows";

type UseNodeTimerArgs = {
  /** When the task began — plantedAt / choppedAt / minedAt / drilledAt. */
  startedAt: number;
  /**
   * The task's un-boosted work, with permanent boosts folded in. Absent only for
   * a task with no work model (fish processing, an entry chained without a start
   * of its own), which counts down to `fallbackReadyAt` instead.
   */
  baseDurationMs?: number;
  /** The activity's live speed windows (e.g. getTreeBoostWindows). */
  windows: BoostWindow[];
  /** Ready time for a task with no `baseDurationMs`. */
  fallbackReadyAt?: number;
  /**
   * Whether anything is actually running. False for an empty plot/patch, so the
   * component doesn't re-render on a clock it isn't showing. Defaults to true.
   */
  live?: boolean;
};

type NodeTimer = {
  /** Live clock, ticking once a second while the task runs. */
  now: number;
  readyAt: number;
  /**
   * Remaining WORK in seconds. Art thresholds and fill bars must use this, not
   * `countdownSeconds` — how grown a plant is doesn't move at wall-clock rate
   * while a boost window is running.
   */
  workLeftSeconds: number;
  /**
   * Remaining wall-clock seconds until ready — the reading every timer shows.
   * A window that has not started yet (forecast weather) is not counted.
   */
  countdownSeconds: number;
};

/**
 * The countdown maths shared by every node with a speed-boostable timer (crops,
 * trees, rocks, fruit, flowers, greenhouse pots, oil).
 *
 * `readyAt` is the actual wall-clock time the node is ready. It is derived live
 * from the windows, so it already accounts for a boost that expires part-way
 * through; it only moves when a booster is placed or burned. The countdown
 * shown leaves out a window that has not started yet (forecast weather), so it
 * can step up or down when that window begins, and then matches `readyAt`.
 */
export function useNodeTimer({
  startedAt,
  baseDurationMs,
  windows,
  fallbackReadyAt,
  live = true,
}: UseNodeTimerArgs): NodeTimer {
  const windowed = baseDurationMs !== undefined;

  const readyAt = windowed
    ? computeReadyAt({ startedAt, baseDurationMs, windows })
    : (fallbackReadyAt ?? startedAt);

  const now = useNow({ live, autoEndAt: readyAt });

  // The countdown leaves out weather that is forecast but has not begun, so
  // it only changes once the event starts. `readyAt` still counts it.
  const shownReadyAt = windowed
    ? computeReadyAt({
        startedAt,
        baseDurationMs,
        windows: windows.filter((window) => window.from <= now),
      })
    : readyAt;
  const countdownSeconds = Math.max((shownReadyAt - now) / 1000, 0);
  const workLeftSeconds = windowed
    ? Math.max(
        (baseDurationMs - workAccruedAt({ startedAt, at: now, windows })) /
          1000,
        0,
      )
    : countdownSeconds;

  return {
    now,
    readyAt,
    workLeftSeconds,
    countdownSeconds,
  };
}
