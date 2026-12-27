import type { BuildingName } from "features/game/types/buildings";

/**
 * Emitted on the scene's event bus when a farm hand waves at a building's
 * NPC, so whoever draws that NPC can wave back. Payload: `NpcGreeting`.
 */
export const NPC_GREETED_EVENT = "farmHand:greetedNpc";

export type NpcGreeting = { building: BuildingName; id: string };
