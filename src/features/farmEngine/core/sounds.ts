import { Howl } from "howler";
import { SOUNDS } from "assets/sound-effects/soundEffects";
import { isSoundSilenced } from "lib/utils/soundGate";
import { claimSoundSlot, registerSound } from "lib/utils/hooks/useSound";

/**
 * World sound effects for the engine — the same Howl configs the DOM farm's
 * useSound hook builds, callable from Phaser code. Registered with the hook's
 * preloader (fetched on the first interaction, like the farm components'
 * clips), sharing its 15ms debounce and small pitch variance. Skipped while
 * muted or hidden (lib/utils/soundGate).
 */

const PITCH_VARIANCE = 0.1;

const HOWLS = {
  harvest: new Howl({
    src: [SOUNDS.resources.harvest],
    preload: false,
    volume: 0.24,
  }),
  plant: new Howl({
    src: [SOUNDS.resources.plant],
    preload: false,
    volume: 0.23,
  }),
  chop: new Howl({
    src: SOUNDS.resources.chop,
    preload: false,
    volume: 0.3,
  }),
  tree_fall: new Howl({
    src: [SOUNDS.resources.tree_fall],
    preload: false,
    volume: 0.45,
  }),
  mining: new Howl({
    src: SOUNDS.resources.mining,
    preload: false,
    volume: 0.25,
  }),
  mining_fall: new Howl({
    src: SOUNDS.resources.mining_fall,
    preload: false,
    volume: 0.14,
  }),
  mushroom_1: new Howl({
    src: [SOUNDS.resources.mushroom_1],
    preload: false,
    volume: 0.28,
  }),
  mushroom_2: new Howl({
    src: [SOUNDS.resources.mushroom_2],
    preload: false,
    volume: 0.16,
  }),
  mushroom_3: new Howl({
    src: [SOUNDS.resources.mushroom_3],
    preload: false,
    volume: 0.18,
  }),
  // Animal houses [useSound.ts animal configs]
  feed_animal: new Howl({
    src: [SOUNDS.animals.feed_animal],
    preload: false,
    volume: 0.08,
  }),
  cow_collect: new Howl({
    src: [SOUNDS.animals.cow_collect],
    preload: false,
    volume: 0.17,
  }),
  sheep_collect: new Howl({
    src: [SOUNDS.animals.sheep_collect],
    preload: false,
    volume: 0.17,
  }),
  chicken_collect: new Howl({
    src: [SOUNDS.animals.chicken_collect],
    preload: false,
    volume: 0.1,
  }),
  // [useSound.ts] the Pig's own feed / claim / cure voices
  pig_collect: new Howl({
    src: [SOUNDS.animals.pig_collect],
    preload: false,
    volume: 0.1,
  }),
  pig_feed: new Howl({
    src: [SOUNDS.animals.pig_feed],
    preload: false,
    volume: 0.14,
  }),
  pig_cure: new Howl({
    src: [SOUNDS.animals.pig_cure],
    preload: false,
    volume: 0.13,
  }),
  produce_drop: new Howl({
    src: [SOUNDS.animals.produce_drop],
    preload: false,
    volume: 0.25,
  }),
  cure_animal: new Howl({
    src: [SOUNDS.animals.cure_animal],
    preload: false,
    volume: 0.15,
  }),
  level_up: new Howl({
    src: [SOUNDS.notifications.level_up],
    preload: false,
    volume: 0.1,
  }),
  // Building clicks [useSound.ts configs: shop/bakery/barn]
  shop: new Howl({
    src: [SOUNDS.buildings.shop],
    preload: false,
    volume: 0.14,
  }),
  bakery: new Howl({
    src: [SOUNDS.buildings.kitchen],
    preload: false,
    volume: 0.12,
  }),
  barn: new Howl({
    src: [SOUNDS.buildings.barn],
    preload: false,
    volume: 0.25,
  }),
  // Collectible clicks [useSound.ts configs: fountain/burning]
  fountain: new Howl({
    src: [SOUNDS.misc.fountain],
    preload: false,
    volume: 0.1,
  }),
  burning: new Howl({
    src: [SOUNDS.loops.fire],
    preload: false,
    volume: 0.5,
  }),
};

/**
 * [useSound] the DOM farm's components register their clips as they mount.
 * The Fountain and Wicker Man clips belong to those collectibles alone, so
 * they keep loading on first play; everything else is a farm staple.
 */
const ON_DEMAND = new Set<keyof typeof HOWLS>(["fountain", "burning"]);
(Object.keys(HOWLS) as (keyof typeof HOWLS)[])
  .filter((name) => !ON_DEMAND.has(name))
  .forEach((name) => registerSound(HOWLS[name]));

/** The DOM mushroom pick: one of the three squeaks at random. */
export function playMushroomSound() {
  const pick = Math.floor(Math.random() * 3) + 1;
  playSound(`mushroom_${pick}` as keyof typeof HOWLS);
}

/** [useSound isPlaying] for the clicks that don't restart a running sound. */
export function isSoundPlaying(name: keyof typeof HOWLS) {
  return HOWLS[name].playing();
}

export function playSound(name: keyof typeof HOWLS) {
  if (isSoundSilenced()) return;
  if (!claimSoundSlot()) return;

  const howl = HOWLS[name];
  if (howl.state() === "unloaded") howl.load();
  howl.rate(1 - PITCH_VARIANCE / 2 + Math.random() * PITCH_VARIANCE);
  howl.play();
}
