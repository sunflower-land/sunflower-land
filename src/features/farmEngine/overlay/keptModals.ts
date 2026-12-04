import { useContext, useEffect, useState } from "react";
import { useSelector } from "@xstate/react";

import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState } from "features/game/types/game";
import type { FarmModalName, FarmModalRequest } from "../bridge/GameBridge";

/**
 * The DOM farm mounts each modal inside its building/character component and
 * only toggles `show` [FirePit.tsx, Composter.tsx, PlayerNPC.tsx ...]. So a
 * modal plays its close sound and exit fade, and keeps its local state (the
 * selected recipe, the open tab) between visits.
 *
 * These helpers give the farm modal hosts the same lifetime: a host mounts on
 * its first open and then stays mounted with `show` toggled, one per
 * building/entity instance (the key), like one DOM component per instance.
 */

/** How long a lingering host stays mounted after it hides (exit fade). */
export const MODAL_EXIT_MS = 400;

type Kept<T> = { key: string; data: T; show: boolean };

/**
 * Every instance of modal `name` opened so far, with whether it is the one
 * open now. `lingerMs` drops a hidden instance after its exit fade instead of
 * keeping it: for DOM modals whose component unmounts on close (renew flows),
 * where state must start fresh on the next open.
 */
export function useKeptRequests<T = unknown>(
  open: FarmModalRequest | undefined,
  name: FarmModalName,
  keyOf: (data: T) => string = () => name,
  lingerMs?: number,
): Kept<T>[] {
  const [kept, setKept] = useState<ReadonlyMap<string, T>>(() => new Map());

  const openKey =
    open?.name === name ? keyOf((open.data ?? {}) as T) : undefined;
  // Adopt a newly opened instance in this render [React: storing
  // information from previous renders], so it never misses a frame.
  if (
    openKey !== undefined &&
    (!kept.has(openKey) || kept.get(openKey) !== open?.data)
  ) {
    const next = new Map(kept);
    next.set(openKey, open?.data as T);
    setKept(next);
  }

  useEffect(() => {
    if (lingerMs === undefined) return;
    if (![...kept.keys()].some((key) => key !== openKey)) return;
    // Cleared if another instance opens first, so `openKey` is current.
    const timer = setTimeout(
      () =>
        setKept((current) => {
          const next = new Map<string, T>();
          if (openKey !== undefined && current.has(openKey)) {
            next.set(openKey, current.get(openKey) as T);
          }
          return next;
        }),
      lingerMs,
    );
    return () => clearTimeout(timer);
  }, [kept, openKey, lingerMs]);

  return [...kept].map(([key, data]) => ({
    key,
    data,
    show: key === openKey,
  }));
}

const _state = (state: MachineState) => state.context.state;
/** While hidden, every new state counts as "unchanged": no re-render. */
const _unchanged = () => true;

/**
 * The game state while `show` is true; the last state seen while shown
 * otherwise. A host kept mounted behind a closed modal then does not
 * re-render on every game transition, and its content still has data
 * during the exit fade.
 */
export function useStateWhileShown(show: boolean): GameState {
  const { gameService } = useContext(Context);
  return useSelector(gameService, _state, show ? undefined : _unchanged);
}

/**
 * [LaTomatina.tsx / Airdrop.tsx / Building.tsx ...] the DOM modal lives in
 * its entity's component, so it disappears with the entity and nothing stays
 * "open". A host whose entity is gone closes its request, which also lifts
 * the engine's input gate.
 */
export function useCloseWhenMissing(
  show: boolean,
  present: boolean,
  onClose: () => void,
) {
  useEffect(() => {
    if (show && !present) onClose();
  }, [show, present, onClose]);
}
