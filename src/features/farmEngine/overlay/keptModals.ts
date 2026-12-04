import { useContext, useEffect, useReducer, useRef } from "react";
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
  const kept = useRef(new Map<string, T>());
  const [, rerender] = useReducer((count: number) => count + 1, 0);

  const openKey =
    open?.name === name ? keyOf((open.data ?? {}) as T) : undefined;
  // Idempotent: the same request always lands on the same key.
  if (openKey !== undefined) kept.current.set(openKey, open?.data as T);

  const openKeyRef = useRef(openKey);
  openKeyRef.current = openKey;

  useEffect(() => {
    if (lingerMs === undefined) return;
    const stale = [...kept.current.keys()].filter((key) => key !== openKey);
    if (stale.length === 0) return;
    const timer = setTimeout(() => {
      stale.forEach((key) => {
        if (key !== openKeyRef.current) kept.current.delete(key);
      });
      rerender();
    }, lingerMs);
    return () => clearTimeout(timer);
  }, [openKey, lingerMs]);

  return [...kept.current].map(([key, data]) => ({
    key,
    data,
    show: key === openKey,
  }));
}

const _state = (state: MachineState) => state.context.state;
const _none = () => undefined;

/**
 * The game state while `show` is true; the last seen state otherwise. A host
 * kept mounted behind a closed modal then does not re-render on every game
 * transition, and its content still has data during the exit fade.
 */
export function useStateWhileShown(show: boolean): GameState {
  const { gameService } = useContext(Context);
  const live = useSelector(gameService, show ? _state : _none);
  const last = useRef<GameState>(
    live ?? gameService.getSnapshot().context.state,
  );
  if (live) last.current = live;
  return last.current;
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
