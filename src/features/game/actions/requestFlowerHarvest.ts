import { openModals } from "components/ui/openModals";
import { ART_MODE } from "features/auth/lib/authMachine";
import { isFlowerReadyToHarvest } from "features/game/lib/flowerBedReadiness";
import type {
  MachineInterpreter,
  MachineState,
  PastAction,
} from "features/game/lib/gameMachine";
import { serializeByKey } from "lib/utils/serializeByKey";

const pendingHarvests = new WeakMap<MachineInterpreter, Set<string>>();
const confirmInOrder = serializeByKey<MachineInterpreter>();

const canHarvest = (state: MachineState) =>
  state.matches("playing") || state.matches("autosaving");

async function waitForSavedPlanting(
  gameService: MachineInterpreter,
  id: string,
  planting: PastAction | undefined,
  signal: AbortSignal,
) {
  const initialBeds = gameService.getSnapshot().context.unconfirmedFlowerBeds;
  let subscription: ReturnType<MachineInterpreter["subscribe"]> | undefined;
  let cancel: () => void;
  return new Promise<boolean>((resolve) => {
    cancel = () => resolve(false);
    signal.addEventListener("abort", cancel);
    subscription = gameService.subscribe({
      next: (state) => {
        if (!canHarvest(state)) {
          cancel();
          return;
        }
        if (planting && state.context.actions.includes(planting)) return;

        const beds = state.context.unconfirmedFlowerBeds;
        if (!beds?.has(id)) resolve(true);
        else if (beds !== initialBeds) cancel();
      },
      complete: cancel,
    });

    // SAVE also schedules a follow-up when a different save is already running.
    const snapshot = gameService.getSnapshot();
    if (!snapshot.matches("autosaving") || !snapshot.context.saveQueued) {
      gameService.send({ type: "SAVE" });
    }
  }).finally(() => {
    subscription?.unsubscribe();
    signal.removeEventListener("abort", cancel);
  });
}

async function waitForClosedModals(signal: AbortSignal) {
  while (openModals.get() > 0 && !signal.aborted) {
    await new Promise<void>((resolve) => {
      const finish = () => {
        unsubscribe();
        signal.removeEventListener("abort", finish);
        resolve();
      };
      const unsubscribe = openModals.subscribe((count) => {
        if (count === 0) finish();
      });
      signal.addEventListener("abort", finish);
    });
  }
}

export async function requestFlowerHarvest(
  gameService: MachineInterpreter,
  id: string,
  showCongratulations: (confirm: () => void) => void,
  signal: AbortSignal,
) {
  const initial = gameService.getSnapshot();
  if (signal.aborted || !canHarvest(initial)) return;

  const pending = pendingHarvests.get(gameService) ?? new Set<string>();
  if (pending.has(id)) return;
  pending.add(id);
  pendingHarvests.set(gameService, pending);

  const readyFlower = () => {
    const snapshot = gameService.getSnapshot();
    if (signal.aborted || !canHarvest(snapshot)) return;
    if (!ART_MODE && snapshot.context.unconfirmedFlowerBeds?.has(id)) return;
    const game = snapshot.context.state;
    const bed = game.flowers.flowerBeds[id];
    if (
      !bed?.flower ||
      bed.x === undefined ||
      bed.y === undefined ||
      !isFlowerReadyToHarvest(Date.now(), bed.flower, game)
    ) {
      return;
    }
    return {
      needsConfirmation:
        !game.farmActivity[`${bed.flower.name} Harvested`] ||
        !!bed.flower.reward,
    };
  };
  const harvest = () => gameService.send({ type: "flower.harvested", id });

  try {
    const planting = initial.context.actions.find(
      (action) => action.type === "flower.planted" && action.id === id,
    );
    if (
      !ART_MODE &&
      initial.context.unconfirmedFlowerBeds?.has(id) &&
      initial.context.actions.length === 0
    ) {
      // An empty SAVE is skipped. Reload the player's farm rather than
      // harvesting from stale local state or waiting for an unrelated action.
      if (initial.matches("playing") && !initial.context.visitorId) {
        gameService.send({ type: "REFRESH" });
      }
      return;
    }
    // Only the save that carries this bed's planting is needed for its yield.
    if (
      !ART_MODE &&
      (planting || initial.context.unconfirmedFlowerBeds?.has(id)) &&
      !(await waitForSavedPlanting(gameService, id, planting, signal))
    ) {
      return;
    }

    const flower = readyFlower();
    if (!flower) return;
    if (!flower.needsConfirmation) {
      harvest();
      return;
    }

    await confirmInOrder(gameService, async () => {
      await waitForClosedModals(signal);
      const current = readyFlower();
      if (!current) return;
      if (!current.needsConfirmation) {
        harvest();
        return;
      }

      await new Promise<void>((resolve) => {
        const finish = () => {
          signal.removeEventListener("abort", finish);
          resolve();
        };
        signal.addEventListener("abort", finish);
        showCongratulations(() => {
          if (readyFlower()) harvest();
          finish();
        });
      });
    });
  } finally {
    pending.delete(id);
    if (pending.size === 0) pendingHarvests.delete(gameService);
  }
}
