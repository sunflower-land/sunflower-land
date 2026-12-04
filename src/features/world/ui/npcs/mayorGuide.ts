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

  /** NPCs the Mayor can lead the player to. Empty outside the plaza. */
  public get npcs() {
    return this.destinations;
  }

  /** The scene offers tours to these NPCs. Returns a function to stop. */
  public listen(npcs: NPCName[], cb: (npc: NPCName) => void) {
    this.destinations = npcs;
    this.listener = cb;

    return () => {
      if (this.listener !== cb) return;

      this.listener = undefined;
      this.destinations = [];
    };
  }

  /** Ask the Mayor to walk the player to this NPC. */
  public request(npc: NPCName) {
    this.listener?.(npc);
  }
}

export const mayorGuideManager = new MayorGuideManager();
