import { getStateCallbacks, type Room } from "colyseus.js";

type Callbacks = NonNullable<ReturnType<typeof getStateCallbacks>>;

/**
 * Where a room's state change listeners live.
 *
 * Colyseus 0.16 no longer puts `onAdd` / `onRemove` / `onChange` on the
 * received state itself. They are reached through a function bound to the
 * room, conventionally `$`:
 *
 *   const $ = stateCallbacks(room);
 *   $(room.state).messages.onAdd((message) => ...);
 *   $(player).onChange(() => ...);
 *
 * A room with no schema decoder (the synthetic crowd room [dev/fakeRoom.ts])
 * holds plain objects that carry those listeners themselves, so `$` hands
 * them back as they are.
 */
export function stateCallbacks<T>(room: Room<T>): Callbacks {
  return getStateCallbacks(room as Room) ?? ((instance) => instance as never);
}

/**
 * Listen to one received item through `$`: the `changes` option of a
 * [SceneRoster]. Undefined for an item that cannot be listened to, which the
 * roster then polls.
 */
export const itemChanges =
  ($: Callbacks) =>
  (item: unknown, listener: () => void): (() => unknown) | undefined => {
    if (typeof item !== "object" || item === null) return undefined;
    const { onChange } = $(item) as {
      onChange?: (listener: () => void) => unknown;
    };
    if (typeof onChange !== "function") return undefined;
    const detach = onChange(listener);
    return typeof detach === "function"
      ? (detach as () => unknown)
      : () => undefined;
  };
