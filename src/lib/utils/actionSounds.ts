import { Howl } from "howler";
import { SOUNDS } from "assets/sound-effects/soundEffects";
import { isSoundSilenced } from "lib/utils/soundGate";
import { registerSound } from "lib/utils/hooks/useSound";

/**
 * The sound of what a player's action results in: something bought, made,
 * claimed, placed or refused. Call it where the outcome happens, usually just
 * after the event is sent. It works the same from React and from Phaser.
 *
 * A Button has already clicked by then, so these sounds keep their own short
 * debounce instead of the shared one, which would drop them. The debounce is
 * per cue: an action sent in a loop (harvest all) plays once.
 */

const PITCH_VARIANCE = 0.1;
const REPEAT_MS = 80;

const { actions, resources, notifications, ui, desert, buildings } = SOUNDS;

const CUES = {
  // Money
  buy: { src: actions.buy, volume: 0.14 },
  sell: { src: ui.sfl, volume: 0.16 },
  coins_gain: { src: ui.sfl, volume: 0.16 },
  // Rewards and progress
  claim_reward: { src: actions.claim_reward, volume: 0.13 },
  chest_open: { src: desert.reveal, volume: 0.13 },
  level_up: { src: notifications.level_up, volume: 0.1 },
  unlock: { src: actions.unlock, volume: 0.28 },
  upgrade: { src: actions.upgrade, volume: 0.27 },
  expand_land: { src: actions.expand_land, volume: 0.28 },
  speed_up: { src: actions.speed_up, volume: 0.32 },
  deliver: { src: actions.deliver, volume: 0.12 },
  // Making things
  craft_start: { src: actions.craft_start, volume: 0.19 },
  craft_collect: { src: actions.craft_collect, volume: 0.14 },
  cook_start: { src: actions.cook_start, volume: 0.07 },
  cook_collect: { src: actions.cook_collect, volume: 0.16 },
  compost_start: { src: actions.compost_start, volume: 0.14 },
  compost_collect: { src: actions.compost_collect, volume: 0.09 },
  oil: { src: actions.oil, volume: 0.11 },
  // The farm
  plant: { src: resources.plant, volume: 0.23 },
  harvest: { src: resources.harvest, volume: 0.24 },
  water: { src: actions.water, volume: 0.08 },
  fertilise: { src: actions.fertilise, volume: 0.17 },
  honey: { src: actions.honey, volume: 0.16 },
  dig: { src: desert.dig, volume: 0.12 },
  drill: { src: desert.drill, volume: 0.09 },
  pet: { src: actions.pet, volume: 0.12 },
  feed: { src: SOUNDS.animals.feed_animal, volume: 0.08 },
  // Fishing
  fish_cast: { src: actions.fish_cast, volume: 0.12 },
  fish_bite: { src: actions.fish_bite, volume: 0.15 },
  fish_catch: { src: actions.fish_catch, volume: 0.14 },
  fish_escape: { src: actions.fish_escape, volume: 0.13 },
  // Things in the world
  place_item: { src: actions.place_item, volume: 0.17 },
  pickup_item: { src: actions.pickup_item, volume: 0.11 },
  equip: { src: actions.equip, volume: 0.09 },
  poof: { src: actions.poof, volume: 0.07 },
  door: { src: buildings.barn, volume: 0.15 },
  portal: { src: actions.portal, volume: 0.17 },
  boing: { src: actions.boing, volume: 0.12 },
  // Other players
  gift: { src: actions.gift, volume: 0.1 },
  chat: { src: actions.chat, volume: 0.07 },
  cheer: { src: actions.cheer, volume: 0.11 },
  // A plain yes or no
  confirm: { src: actions.confirm, volume: 0.11 },
  refuse: { src: actions.refuse, volume: 0.17 },
} satisfies Record<string, { src: string; volume: number }>;

export type ActionCue = keyof typeof CUES;

const HOWLS = Object.fromEntries(
  Object.entries(CUES).map(([cue, { src, volume }]) => [
    cue,
    new Howl({ src: [src], preload: false, volume }),
  ]),
) as Record<ActionCue, Howl>;

// Fetched with the rest on the player's first tap; a file shared by two
// cues is fetched once by each Howl, so the shared ones load on demand.
const SHARED = new Set<ActionCue>([
  "sell",
  "coins_gain",
  "chest_open",
  "level_up",
  "plant",
  "harvest",
  "dig",
  "drill",
  "feed",
  "door",
]);
(Object.keys(HOWLS) as ActionCue[])
  .filter((cue) => !SHARED.has(cue))
  .forEach((cue) => registerSound(HOWLS[cue]));

const lastPlayedAt: Partial<Record<ActionCue, number>> = {};

export function playActionSound(cue: ActionCue) {
  if (isSoundSilenced()) return;

  const now = performance.now();
  if (now - (lastPlayedAt[cue] ?? -Infinity) < REPEAT_MS) return;
  lastPlayedAt[cue] = now;

  const howl = HOWLS[cue];
  if (howl.state() === "unloaded") howl.load();
  howl.rate(1 - PITCH_VARIANCE / 2 + Math.random() * PITCH_VARIANCE);
  howl.play();
}
