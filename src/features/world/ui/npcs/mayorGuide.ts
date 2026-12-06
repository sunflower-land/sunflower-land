import type { NPCName } from "lib/npcs";
import { capitalizeFirstLetters } from "lib/utils/capitalize";
import { NAME_ALIASES } from "features/world/containers/BumpkinContainer";

/** An NPC's name as their label in the plaza shows it. */
export const getPlazaNPCLabel = (npc: NPCName) =>
  capitalizeFirstLetters(NAME_ALIASES[npc] ?? npc);

/**
 * Connects the Mayor's panel to the plaza scene: the scene says which NPCs he
 * can show the player to, and the panel asks it to start a tour.
 */
class MayorGuideManager {
  private listener?: (npc: NPCName) => void;
  private destinations: NPCName[] = [];
  private subscribers = new Set<() => void>();

  /** NPCs the Mayor can lead the player to. Empty outside the plaza. */
  public get npcs() {
    return this.destinations;
  }

  /** The scene offers tours to these NPCs. Returns a function to stop. */
  public listen(npcs: NPCName[], cb: (npc: NPCName) => void) {
    this.destinations = npcs;
    this.listener = cb;
    this.notify();

    return () => {
      if (this.listener !== cb) return;

      this.listener = undefined;
      this.destinations = [];
      this.notify();
    };
  }

  /**
   * Called whenever the NPCs he can lead the player to change. For
   * useSyncExternalStore. Returns a function to unsubscribe.
   */
  public subscribe = (cb: () => void) => {
    this.subscribers.add(cb);

    return () => {
      this.subscribers.delete(cb);
    };
  };

  private notify() {
    this.subscribers.forEach((cb) => cb());
  }

  /** Ask the Mayor to walk the player to this NPC. */
  public request(npc: NPCName) {
    this.listener?.(npc);
  }
}

export const mayorGuideManager = new MayorGuideManager();
