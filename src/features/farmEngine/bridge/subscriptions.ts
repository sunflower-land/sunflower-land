import type {
  MachineInterpreter,
  MachineState,
} from "features/game/lib/gameMachine";

export type Unsubscribe = () => void;

/**
 * One shared empty record for selectors that default a missing map
 * (`game.pets?.nfts ?? EMPTY_RECORD`). A fresh `{}` per call fails the
 * identity check on every machine transition, so its renderer re-synced on
 * every tap anywhere on the farm.
 */
export const EMPTY_RECORD: Readonly<Record<string, never>> = Object.freeze({});

/** No slice read yet (the initial selector threw). */
const UNSET: unique symbol = Symbol("unset");

export type StateSelector<S> = (state: MachineState) => S;

export type EqualityFn<S> = (a: S, b: S) => boolean;

/**
 * The non-React equivalent of useSelector: run `selector` over every machine
 * transition and call `onChange` only when the selected slice actually changes
 * per `equals`. This is the ONLY way engine code reads game state — no
 * whole-state pushes, no registry.
 *
 * Never fires on subscribe; callers that need the initial slice read it
 * synchronously (bridge.select) before subscribing, which keeps sync() call
 * sites explicit about mount vs change.
 */
export function subscribeSelector<S>(
  service: MachineInterpreter,
  selector: StateSelector<S>,
  onChange: (slice: S) => void,
  equals: EqualityFn<S> = Object.is,
): Unsubscribe {
  let failures = 0;
  const report = (error: unknown) => {
    failures += 1;
    // oxlint-disable-next-line no-console
    if (failures <= 3) console.error("[farmEngine] subscriber threw", error);
  };
  // A selector that can't read this farm's data must not throw out of the
  // subscribe call (scene creation) either.
  let current: S | typeof UNSET = UNSET;
  try {
    current = selector(service.getSnapshot());
  } catch (error) {
    report(error);
  }

  const subscription = service.subscribe((state) => {
    // Isolate every subscriber — the selector and comparator included. Under
    // xstate v4 the interpreter ran its listeners in a loop that RETHREW, so
    // one renderer throwing inside its selector or sync() aborted every
    // listener queued behind it AND propagated out of gameService.send(). The
    // farm then looked alive — it still painted and panned, because rendering
    // doesn't depend on subscriptions — while nothing reacted to state any
    // more. That was the "everything crashed behind the scenes" freeze.
    // xstate v5 carries on and raises the throw as an uncaught error; it is
    // still caught here, to log it sparingly and to retry the slice.
    try {
      const next = selector(state);
      if (current !== UNSET && equals(current, next)) return;
      onChange(next);
      // Only commit the slice once the subscriber actually consumed it, so a
      // transient failure re-syncs on the next change instead of going
      // permanently stale.
      current = next;
      failures = 0;
    } catch (error) {
      report(error);
    }
  });

  return () => subscription.unsubscribe();
}

/**
 * Shallow equality over a Record keyed by entity id — the right comparator for
 * most entity slices ({ [id]: entity }): reference-equal values, same key set.
 * Event handlers produce fresh objects only for what they touch, so this keeps
 * an untouched slice from waking its renderer.
 */
export function shallowRecordEquals<V>(
  a: Record<string, V>,
  b: Record<string, V>,
): boolean {
  if (a === b) return true;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => a[key] === b[key]);
}
