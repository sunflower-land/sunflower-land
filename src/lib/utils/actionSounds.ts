import { Howl } from "howler";
import { SOUNDS } from "assets/sound-effects/soundEffects";
import { isSoundSilenced } from "lib/utils/soundGate";
import { registerSound } from "lib/utils/hooks/useSound";
import { getVolumeSetting } from "lib/utils/hooks/useAudioVolume";
import { DUCK_DEPTH, duckDepthAt, duckMusic } from "lib/utils/musicDuck";
import {
  type CueSpec,
  VARIATION,
  claimCue,
  noteControlSound,
  playVaried,
  pressLeadMs,
} from "lib/utils/soundVariation";

/**
 * The sound of what a player's action results in: something bought, made,
 * claimed, placed or refused. Call it where the outcome happens, usually just
 * after the event is sent. It works the same from React and from Phaser.
 *
 * Each cue has its own short throttle: an action sent in a loop (harvest
 * all) plays once. When a Button was just pressed, the cue starts a beat
 * after its click, so the two are heard as press then result.
 *
 * All tuning lives in the tables below, never at the call sites.
 */

const { actions, resources, notifications, ui, desert, buildings } = SOUNDS;
const { tonal, tap, work, voice, whoosh } = VARIATION;

/**
 * Stems are layered over a big moment's own sound, a little after it: the
 * cause first, then the reward blooming over it.
 */
const STEMS = {
  sparkle: { src: actions.sparkle, volume: 0.2, ...tonal },
  bloom: { src: actions.bloom, volume: 0.22, ...tonal },
  fanfare: { src: actions.fanfare, volume: 0.3, ...tonal },
} satisfies Record<string, CueSpec & { src: string }>;

type Stem = {
  stem: keyof typeof STEMS;
  delayMs: number;
  /** Two bright stems together are harsh, so the later one sits back. */
  gain: number;
  /** Moves the stem into the key of the sound it is layered with. */
  cents?: number;
};

type Cue = CueSpec & {
  src: string;
  stems?: Stem[];
  /** Dip the music under the cue [musicDuck]. Only for rare, big moments. */
  duck?: { depth: number; holdS: number };
  /** Counts as the gesture's sound: a panel opening with it stays silent. */
  quietsPanel?: boolean;
};

/**
 * Levels follow one order: interface (yes, no) under causes (work, starting
 * something), causes under payoffs (collecting, being paid), payoffs under
 * fanfares. Each number also makes up for how loud its file is, so a quiet
 * file can carry a higher number than a loud one in the same class.
 */
const CUES = {
  // Money
  buy: { src: actions.buy, volume: 0.2, ...tap },
  sell: { src: ui.sfl, volume: 0.22, ...tap },
  coins_gain: { src: ui.sfl, volume: 0.22, ...tap },
  // Rewards and progress. A claim can repeat every few seconds (a dig, a
  // round of a minigame), so it does not dip the music.
  claim_reward: {
    src: actions.claim_reward,
    volume: 0.14,
    ...tonal,
    stems: [{ stem: "sparkle", delayMs: 120, gain: 0.7 }],
  },
  chest_open: {
    src: desert.reveal,
    volume: 0.28,
    ...tonal,
    stems: [
      { stem: "sparkle", delayMs: 150, gain: 0.7 },
      { stem: "bloom", delayMs: 400, gain: 0.8 },
    ],
    duck: { depth: DUCK_DEPTH.fanfare, holdS: 1.4 },
  },
  level_up: {
    src: notifications.level_up,
    volume: 0.22,
    ...tonal,
    stems: [{ stem: "sparkle", delayMs: 250, gain: 0.6 }],
    duck: { depth: DUCK_DEPTH.fanfare, holdS: 2.4 },
  },
  unlock: {
    src: actions.unlock,
    volume: 0.28,
    ...tonal,
    duck: { depth: DUCK_DEPTH.hero, holdS: 0.4 },
  },
  upgrade: {
    src: actions.upgrade,
    volume: 0.3,
    ...tonal,
    duck: { depth: DUCK_DEPTH.hero, holdS: 0.4 },
  },
  // New land or a new cave room being revealed
  expand_land: {
    src: actions.expand_land,
    volume: 0.3,
    ...tonal,
    stems: [
      // The drum, then three rising notes that land on a held C at 700 ms.
      // The sparkle and bloom are recorded in A, so they are moved up to C.
      { stem: "fanfare", delayMs: 100, gain: 1 },
      { stem: "sparkle", delayMs: 720, gain: 0.7, cents: 300 },
      { stem: "bloom", delayMs: 950, gain: 0.8, cents: 300 },
    ],
    duck: { depth: DUCK_DEPTH.fanfare, holdS: 2.2 },
    quietsPanel: true,
  },
  // Something finished building while the player watched
  ready: { src: actions.ready, volume: 0.18, ...tonal },
  speed_up: { src: actions.speed_up, volume: 0.32, ...whoosh },
  deliver: { src: actions.deliver, volume: 0.17, ...tap },
  // Making things
  craft_start: { src: actions.craft_start, volume: 0.22, ...tap },
  craft_collect: { src: actions.craft_collect, volume: 0.2, ...tap },
  cook_start: { src: actions.cook_start, volume: 0.1, ...tap },
  cook_collect: { src: actions.cook_collect, volume: 0.21, ...tap },
  compost_start: { src: actions.compost_start, volume: 0.16, ...tap },
  compost_collect: { src: actions.compost_collect, volume: 0.13, ...tap },
  oil: { src: actions.oil, volume: 0.15, ...tap },
  // The farm
  plant: { src: resources.plant, volume: 0.25, ...work },
  harvest: { src: resources.harvest, volume: 0.24, ...work },
  water: { src: actions.water, volume: 0.1, ...work },
  fertilise: { src: actions.fertilise, volume: 0.24, ...work },
  honey: { src: actions.honey, volume: 0.22, ...tap },
  dig: { src: desert.dig, volume: 0.15, ...work },
  drill: { src: desert.drill, volume: 0.1, ...work },
  pet: { src: actions.pet, volume: 0.13, ...voice },
  feed: { src: SOUNDS.animals.feed_animal, volume: 0.11, ...work },
  // Fishing
  fish_cast: { src: actions.fish_cast, volume: 0.17, ...whoosh },
  fish_bite: { src: actions.fish_bite, volume: 0.17, ...tap },
  fish_catch: { src: actions.fish_catch, volume: 0.16, ...tap },
  // The rarer the fish, the higher the sparkle, and never much louder. The
  // splash rings on A, as the stems do, so its random pitch is kept tight. It
  // peaks at 300 ms, and the stems follow.
  fish_catch_expert: {
    src: actions.fish_catch,
    volume: 0.16,
    ...tonal,
    stems: [{ stem: "sparkle", delayMs: 330, gain: 0.5 }],
  },
  fish_catch_marvel: {
    src: actions.fish_catch,
    volume: 0.16,
    ...tonal,
    stems: [
      { stem: "sparkle", delayMs: 330, gain: 0.5, cents: 500 },
      { stem: "bloom", delayMs: 600, gain: 0.8 },
    ],
    duck: { depth: DUCK_DEPTH.hero, holdS: 1 },
  },
  fish_escape: { src: actions.fish_escape, volume: 0.18, ...tap },
  // Things in the world
  place_item: { src: actions.place_item, volume: 0.2, ...tap },
  pickup_item: { src: actions.pickup_item, volume: 0.1, ...tap },
  // A dab of the landscaping brush; a drag paints several in a row
  paint: { src: actions.paint, volume: 0.17, ...work },
  equip: { src: actions.equip, volume: 0.08, ...tap },
  poof: { src: actions.poof, volume: 0.07, ...whoosh },
  door: { src: buildings.barn, volume: 0.12, ...tap },
  portal: { src: actions.portal, volume: 0.22, ...whoosh },
  boing: { src: actions.boing, volume: 0.15, ...tap },
  // Other players
  gift: { src: actions.gift, volume: 0.13, ...tap },
  chat: { src: actions.chat, volume: 0.08, ...tap },
  cheer: { src: actions.cheer, volume: 0.15, ...voice },
  // A plain yes or no
  confirm: { src: actions.confirm, volume: 0.14, ...VARIATION.ui },
  refuse: { src: actions.refuse, volume: 0.16, ...VARIATION.refuse },
  // A tree that can't be chopped: knuckles on the trunk
  refuse_tree: {
    src: actions.refuse_tree,
    volume: 0.3,
    ...VARIATION.refuse,
  },
} satisfies Record<string, Cue>;

export type ActionCue = keyof typeof CUES;

const howlOf = ({ src, volume }: { src: string; volume: number }) =>
  new Howl({ src: [src], preload: false, volume });

const HOWLS = Object.fromEntries(
  Object.entries(CUES).map(([cue, spec]) => [cue, howlOf(spec)]),
) as Record<ActionCue, Howl>;

const STEM_HOWLS = Object.fromEntries(
  Object.entries(STEMS).map(([stem, spec]) => [stem, howlOf(spec)]),
) as Record<keyof typeof STEMS, Howl>;

// Fetched with the rest on the player's first tap; a file shared by two
// cues is fetched once by each Howl, so the shared ones load on demand.
// The layered cues are fetched up front all the same: loaded late, they
// would start after their own stems.
const SHARED = new Set<ActionCue>([
  "sell",
  "coins_gain",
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
// A stem fetched only when its moment comes would land late
Object.values(STEM_HOWLS).forEach(registerSound);

export function playActionSound(cue: ActionCue) {
  if (isSoundSilenced()) return;

  const spec: Cue = CUES[cue];
  // A layered cue is throttled here as a whole; its stems never are. The
  // key is this table's own: a world sound of the same name must not drop it.
  const leadMs = pressLeadMs();
  if (!claimCue(`action:${cue}`, spec.throttleMs, leadMs)) return;
  if (spec.quietsPanel) noteControlSound();

  const howl = HOWLS[cue];
  // A cue still being fetched starts whenever it arrives, so it plays plain:
  // stems and a dip timed from now would come before it.
  const isReady = howl.state() === "loaded";
  playVaried(howl, spec, { delayMs: leadMs });
  if (!isReady) return;

  spec.stems?.forEach(({ stem, delayMs, gain, cents }) =>
    playVaried(STEM_HOWLS[stem], STEMS[stem], {
      delayMs: leadMs + delayMs,
      gainScale: gain,
      centsOffset: cents,
    }),
  );

  if (spec.duck) {
    // The effects volume is the player's own setting, apart from mute
    const depth = duckDepthAt(spec.duck.depth, getVolumeSetting("effects"));
    duckMusic(depth, spec.duck.holdS, leadMs / 1000);
  }
}
