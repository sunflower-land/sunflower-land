import type { Equipped } from "features/game/types/bumpkin";
import { NPC_WEARABLES, type NPCName } from "lib/npcs";

import archiePortrait from "assets/npcs/archie_portrait.png";
import archieIcon from "assets/npcs/archie_icon.webp";
import archieIdleWalking from "assets/npcs/archie_idle_walking.png";
import archieWaveJump from "assets/npcs/archie_wave_jump.png";
import wadePortrait from "assets/npcs/wade_portrait.png";
import wadeIcon from "assets/npcs/wade_icon.webp";
import wadeIdleWalking from "assets/npcs/wade_idle_walking.png";
import wadeWaveJump from "assets/npcs/wade_wave_jump.png";

/**
 * Hand-drawn art for NPCs that aren't put together from wearables. Same
 * sizes and frame order as the images the animation server makes.
 */
export type NPCArt = {
  /** Texture key of the sheets in the world. */
  key: string;
  /** 100x100, shown above a window. */
  portrait: string;
  /** 20x21 animated, shown in lists. */
  icon: string;
  /** 96x64 frames: idle 0-8, walking 9-16. */
  idleWalking: string;
  /** 96x64 frames: wave 0-13, jump 14-22. */
  waveJump: string;
};

export const NPC_ART: Partial<Record<NPCName, NPCArt>> = {
  archie: {
    key: "npc-archie",
    portrait: archiePortrait,
    icon: archieIcon,
    idleWalking: archieIdleWalking,
    waveJump: archieWaveJump,
  },
  wade: {
    key: "npc-wade",
    portrait: wadePortrait,
    icon: wadeIcon,
    idleWalking: wadeIdleWalking,
    waveJump: wadeWaveJump,
  },
};

const ART_BY_LOOK = new Map<unknown, NPCArt>(
  (Object.keys(NPC_ART) as NPCName[]).map((npc) => [
    NPC_WEARABLES[npc],
    NPC_ART[npc] as NPCArt,
  ]),
);

/**
 * The art for an NPC's entry in NPC_WEARABLES. Matches the entry itself, not
 * what is worn, so a player in the same outfit keeps their own look.
 */
export const getNPCArt = (
  parts: Partial<Equipped> | undefined,
): NPCArt | undefined => ART_BY_LOOK.get(parts);
