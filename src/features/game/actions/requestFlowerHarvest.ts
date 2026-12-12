import { ART_MODE } from "features/auth/lib/authMachine";
import { isFlowerReadyToHarvest } from "features/game/lib/flowerBedReadiness";
import type { MachineInterpreter } from "features/game/lib/gameMachine";
import { flushPendingActions } from "./layoutEffects";

const pendingHarvests = new WeakMap<
  MachineInterpreter,
  { ids: Set<string>; save: Promise<void> }
>();

export async function requestFlowerHarvest(
  gameService: MachineInterpreter,
  id: string,
  showCongratulations: () => void,
  reportSaveTimeout: () => void,
) {
  let pending = pendingHarvests.get(gameService);
  if (pending?.ids.has(id)) return;

  const { actions } = gameService.getSnapshot().context;
  // A newly planted bed can be ready before autosave has confirmed its yield.
  // Wait before collecting so the inventory change reflects the full harvest.
  if (
    !ART_MODE &&
    actions.some(
      (action) => action.type === "flower.planted" && action.id === id,
    )
  ) {
    if (!pending) {
      pending = { ids: new Set(), save: flushPendingActions(gameService) };
      pendingHarvests.set(gameService, pending);
    }
    pending.ids.add(id);
    try {
      await pending.save;
    } catch (error) {
      // The machine already shows save failures. Report a shared wait timeout once.
      if (
        pending.ids.size === 1 &&
        error instanceof Error &&
        error.message === "SAVE_TIMED_OUT"
      ) {
        reportSaveTimeout();
      }
      return;
    } finally {
      pending.ids.delete(id);
      if (pending.ids.size === 0) pendingHarvests.delete(gameService);
    }
  }

  const snapshot = gameService.getSnapshot();
  if (!snapshot.matches("playing") && !snapshot.matches("autosaving")) return;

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

  if (!game.farmActivity[`${bed.flower.name} Harvested`] || bed.flower.reward) {
    showCongratulations();
    return;
  }

  gameService.send({ type: "flower.harvested", id });
}
