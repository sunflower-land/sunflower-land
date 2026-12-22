import type { Howl } from "howler";
import { isSoundSilenced } from "lib/utils/soundGate";

/**
 * How every sound effect is played. Each cue ships one file; the variety
 * comes from a small random pitch and level change on every play, sized to
 * the kind of sound. The three cue tables (useSound, actionSounds and the
 * farm engine's sounds) all play through playVaried.
 */

/** How much one cue may vary, and how soon it may repeat. */
export type Variation = {
  /** Random pitch change each play, in cents either side. */
  cents: number;
  /** Random level change each play, as a fraction either side. */
  gainJitter: number;
  /** A repeat inside this window is dropped. */
  throttleMs: number;
};

/** A cue's level plus its variation. */
export type CueSpec = Variation & { volume: number };

const GAIN_JITTER = 0.12;
const THROTTLE_MS = 60;
// A refusal or a jingle fired twice in a row should be heard once
const SLOW_THROTTLE_MS = 250;

const variation = (cents: number, throttleMs = THROTTLE_MS): Variation => ({
  cents,
  gainJitter: GAIN_JITTER,
  throttleMs,
});

/**
 * The variation classes. Pitch is tight where it carries meaning (a jingle
 * out of tune sounds wrong) and loose where the sound is a noise.
 */
export const VARIATION = {
  /** Jingles and chimes. */
  tonal: variation(25, SLOW_THROTTLE_MS),
  /** Panel open and close, yes and no: the pitch direction is the meaning. */
  ui: variation(40),
  refuse: variation(40, SLOW_THROTTLE_MS),
  /** Buttons, tabs and other single knocks. */
  tap: variation(60),
  /** Tool strikes and farm work. */
  work: variation(100),
  /** Animal voices. */
  voice: variation(100),
  /** Whooshes and poofs. */
  whoosh: variation(140),
  /** Loops and long beds play as recorded. */
  steady: { cents: 0, gainJitter: 0, throttleMs: THROTTLE_MS },
} satisfies Record<string, Variation>;

/**
 * A rising run for counting things up (major pentatonic, one octave), in
 * cents. Each step is wider than any cue's pitch variation, so a rise is
 * always heard as a rise.
 */
export const TALLY_LADDER = [0, 200, 400, 700, 900, 1200];

export const centsToRate = (cents: number) => 2 ** (cents / 1200);

/** A uniform random value between -range and +range. */
export const jitter = (range: number, random = Math.random) =>
  (random() * 2 - 1) * range;

export const variedRate = (
  cents: number,
  centsOffset = 0,
  random = Math.random,
) => centsToRate(jitter(cents, random) + centsOffset);

/** Howler ignores a volume above 1, so the result is capped there. */
export const variedVolume = (
  volume: number,
  gainJitter: number,
  gainScale = 1,
  random = Math.random,
) => Math.min(1, volume * gainScale * (1 + jitter(gainJitter, random)));

/**
 * A per-cue throttle: true when the cue may play at `now` (and records it).
 * Keys do not affect each other, so two different sounds in the same frame
 * both play.
 */
export const createThrottle = () => {
  const lastAt = new Map<string, number>();

  return (key: string, throttleMs: number, now: number) => {
    if (now - (lastAt.get(key) ?? -Infinity) < throttleMs) return false;
    lastAt.set(key, now);
    return true;
  };
};

const throttle = createThrottle();

/**
 * True when this cue has not just played. Stems of a recipe skip this.
 * `delayMs` is how long the cue waits before it starts: the throttle goes by
 * start times, or two calls held back to the same moment would both play.
 */
export const claimCue = (cue: string, throttleMs: number, delayMs = 0) =>
  throttle(cue, throttleMs, performance.now() + delayMs);

/**
 * One sound per gesture. A press on a control (a Button or tab click, a HUD
 * icon, a tapped building) is the gesture's sound:
 * - the outcome of a Button or tab press starts a beat later, so it is heard
 *   as press then result instead of two sounds at once;
 * - a panel that opens or closes right after a control sounded stays silent.
 */
export const PRESS_LEAD_MS = 90;
export const PANEL_QUIET_MS = 150;

/** How long a sound must wait so it starts PRESS_LEAD_MS after the press. */
export const leadAfterPress = (pressedAt: number, now: number) =>
  Math.min(PRESS_LEAD_MS, Math.max(0, PRESS_LEAD_MS - (now - pressedAt)));

export const isPanelQuiet = (soundedAt: number, now: number) =>
  now - soundedAt < PANEL_QUIET_MS;

let pressedAt = -Infinity;
let controlSoundedAt = -Infinity;

/** A control made its sound; `press` for a Button or tab click. */
export const noteControlSound = (press = false) => {
  controlSoundedAt = performance.now();
  if (press) pressedAt = controlSoundedAt;
};

export const pressLeadMs = () => leadAfterPress(pressedAt, performance.now());

export const controlJustSounded = () =>
  isPanelQuiet(controlSoundedAt, performance.now());

export type PlayOptions = {
  /** A fixed pitch shift on top of the random one. */
  centsOffset?: number;
  /** Scales the cue's level, e.g. a stem sitting back behind another. */
  gainScale?: number;
  /** Start this long after the call. */
  delayMs?: number;
};

const start = (
  howl: Howl,
  spec: CueSpec,
  centsOffset: number,
  gainScale: number,
) => {
  if (isSoundSilenced()) return;

  const rate = variedRate(spec.cents, centsOffset);
  const volume = variedVolume(spec.volume, spec.gainJitter, gainScale);

  // Rate and volume go on this play alone. Set on the Howl, they would also
  // change every earlier play of it that is still ringing.
  const id = howl.play();
  const apply = () => {
    howl.rate(rate, id);
    howl.volume(volume, id);
  };

  // A play still waiting on the file or the audio context starts later
  if (howl.playing(id)) apply();
  else howl.once("play", apply, id);
};

/** Play a Howl once with the cue's pitch and level variation. */
export const playVaried = (
  howl: Howl,
  spec: CueSpec,
  { centsOffset = 0, gainScale = 1, delayMs = 0 }: PlayOptions = {},
) => {
  if (isSoundSilenced()) return;

  // Fetch now, so a delayed sound is ready when it is due
  if (howl.state() === "unloaded") howl.load();

  if (delayMs > 0) {
    window.setTimeout(() => start(howl, spec, centsOffset, gainScale), delayMs);
    return;
  }

  start(howl, spec, centsOffset, gainScale);
};
