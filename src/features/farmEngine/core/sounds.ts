import { Howl } from "howler";
import { SOUNDS } from "assets/sound-effects/soundEffects";
import { isSoundSilenced } from "lib/utils/soundGate";
import { registerSound } from "lib/utils/hooks/useSound";
import {
  type CueSpec,
  VARIATION,
  claimCue,
  noteControlSound,
  playVaried,
  pressLeadMs,
} from "lib/utils/soundVariation";

/**
 * World sound effects for the engine: the same cues the DOM farm's useSound
 * hook plays, callable from Phaser code. Registered with the hook's
 * preloader (fetched on the first interaction, like the farm components'
 * clips). Skipped while muted or hidden (lib/utils/soundGate).
 */

const { resources, animals, notifications, buildings, misc, loops } = SOUNDS;
const { tonal, tap, work, voice, steady } = VARIATION;

type WorldCue = CueSpec & {
  src: string;
  /** A tapped building is the gesture's sound: its panel opens silently. */
  gesture?: "control";
};

// Levels mirror the same cues in useSound.ts
const CUES = {
  harvest: { src: resources.harvest, volume: 0.24, ...work },
  plant: { src: resources.plant, volume: 0.25, ...work },
  chop: { src: resources.chop, volume: 0.23, ...work },
  tree_fall: { src: resources.tree_fall, volume: 0.45, ...work },
  mining: { src: resources.mining, volume: 0.21, ...work },
  mining_fall: { src: resources.mining_fall, volume: 0.16, ...work },
  mushroom_1: { src: resources.mushroom_1, volume: 0.28, ...work },
  mushroom_2: { src: resources.mushroom_2, volume: 0.15, ...work },
  mushroom_3: { src: resources.mushroom_3, volume: 0.18, ...work },
  // Animal houses
  feed_animal: { src: animals.feed_animal, volume: 0.11, ...work },
  cow_collect: { src: animals.cow_collect, volume: 0.18, ...voice },
  sheep_collect: { src: animals.sheep_collect, volume: 0.16, ...voice },
  chicken_collect: { src: animals.chicken_collect, volume: 0.14, ...voice },
  pig_collect: { src: animals.pig_collect, volume: 0.14, ...voice },
  pig_feed: { src: animals.pig_feed, volume: 0.18, ...voice },
  pig_cure: { src: animals.pig_cure, volume: 0.14, ...voice },
  produce_drop: { src: animals.produce_drop, volume: 0.28, ...work },
  cure_animal: { src: animals.cure_animal, volume: 0.2, ...tap },
  level_up: { src: notifications.level_up, volume: 0.14, ...tonal },
  // Building taps: one short knock each
  shop: { src: buildings.shop, volume: 0.12, ...tap, gesture: "control" },
  bakery: { src: buildings.kitchen, volume: 0.12, ...tap, gesture: "control" },
  barn: { src: buildings.barn, volume: 0.2, ...tap, gesture: "control" },
  // Collectible taps
  fountain: { src: misc.fountain, volume: 0.12, ...steady },
  burning: { src: loops.fire, volume: 0.35, ...steady },
} satisfies Record<string, WorldCue>;

type WorldSound = keyof typeof CUES;

const HOWLS = Object.fromEntries(
  (Object.entries(CUES) as [WorldSound, WorldCue][]).map(
    ([name, { src, volume }]) => [
      name,
      new Howl({ src: [src], preload: false, volume }),
    ],
  ),
) as Record<WorldSound, Howl>;

/**
 * [useSound] the DOM farm's components register their clips as they mount.
 * The Fountain and Wicker Man clips belong to those collectibles alone, so
 * they keep loading on first play; everything else is a farm staple.
 */
const ON_DEMAND = new Set<WorldSound>(["fountain", "burning"]);
(Object.keys(HOWLS) as WorldSound[])
  .filter((name) => !ON_DEMAND.has(name))
  .forEach((name) => registerSound(HOWLS[name]));

/** The DOM mushroom pick: one of the three squeaks at random. */
export function playMushroomSound() {
  const pick = Math.floor(Math.random() * 3) + 1;
  playSound(`mushroom_${pick}` as WorldSound);
}

/** [useSound isPlaying] for the clicks that don't restart a running sound. */
export function isSoundPlaying(name: WorldSound) {
  return HOWLS[name].playing();
}

// Each axe or pickaxe strike in a row is higher than the last, building up to
// the fall. The step is wide enough that the random pitch never hides it.
const STRIKE_RISE_CENTS = 200;
const STRIKE_GAP_MS = 1500;
const MAX_RISES = 2;
let lastPlay: { name: WorldSound; at: number; rises: number } | undefined;

export function playSound(name: WorldSound) {
  if (isSoundSilenced()) return;

  const cue: WorldCue = CUES[name];
  if (cue.gesture) noteControlSound();
  // After a Button press this sound is the result, so it waits a beat
  const delayMs = cue.gesture ? 0 : pressLeadMs();
  if (!claimCue(name, cue.throttleMs, delayMs)) return;

  // The fall, or any other world sound, starts the strikes from the bottom
  const at = performance.now();
  const rises =
    (name === "chop" || name === "mining") &&
    lastPlay?.name === name &&
    at - lastPlay.at < STRIKE_GAP_MS
      ? Math.min(lastPlay.rises + 1, MAX_RISES)
      : 0;
  lastPlay = { name, at, rises };

  playVaried(HOWLS[name], cue, {
    delayMs,
    centsOffset: rises * STRIKE_RISE_CENTS,
  });
}
