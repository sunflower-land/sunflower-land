import { isSoundSilenced } from "lib/utils/soundGate";

/**
 * Dips the music under an important sound, so the sound lands without being
 * played louder. Only rare, big moments duck: a mix that dips on every
 * harvest or button is heard pumping.
 *
 * The music's level is modelled here instead of read back from the gain
 * node, because a gain read during a ramp is not reliable across browsers.
 */

export const DUCK_ATTACK_S = 0.08;
// About 95% back after 1.1 seconds
export const DUCK_RELEASE_TAU_S = 1.1 / 3;

/** How far the music drops, as a gain. */
export const DUCK_DEPTH = {
  /** Level up, a land reveal, a chest: held for the sound's length. */
  fanfare: 0.2,
  /** An unlock, an upgrade. */
  hero: 0.55,
};

/**
 * The depth to use for a sound played at `effectsVolume` (0 to 1). A quieter
 * sound needs less room, and one that cannot be heard needs none.
 */
export const duckDepthAt = (depth: number, effectsVolume: number) =>
  1 - (1 - depth) * Math.min(1, Math.max(0, effectsVolume));

/** One dip: a ramp from `from` down to `depth`, a hold, then a release. */
export type Duck = {
  startAt: number;
  from: number;
  depth: number;
  releaseAt: number;
};

/** The music's duck gain at time `t` (seconds). 1 is not ducked. */
export const duckLevelAt = (duck: Duck | undefined, t: number) => {
  if (!duck || t <= duck.startAt) return duck?.from ?? 1;

  const attackEnd = duck.startAt + DUCK_ATTACK_S;
  if (t < attackEnd) {
    const progress = (t - duck.startAt) / DUCK_ATTACK_S;
    return duck.from + (duck.depth - duck.from) * progress;
  }
  if (t <= duck.releaseAt) return duck.depth;

  return (
    1 + (duck.depth - 1) * Math.exp(-(t - duck.releaseAt) / DUCK_RELEASE_TAU_S)
  );
};

/**
 * The dip that results from a new duck at `now`. On top of a running dip it
 * may go deeper and last longer, but it never lifts the music early.
 */
export const nextDuck = (
  current: Duck | undefined,
  now: number,
  depth: number,
  holdS: number,
): Duck => {
  const from = duckLevelAt(current, now);

  return {
    startAt: now,
    from,
    depth: Math.min(from, depth),
    releaseAt: Math.max(
      now + DUCK_ATTACK_S + holdS,
      current?.releaseAt ?? -Infinity,
    ),
  };
};

type Music = {
  context: AudioContext;
  gain: GainNode;
  isPlaying: () => boolean;
};

let music: Music | undefined;
let current: Duck | undefined;

/**
 * The node the music plays through to be ducked: connect the music's volume
 * gain to it. It is separate from the volume gain because one gain cannot
 * carry the player's volume and this automation at once.
 */
export const getMusicDuckGain = (
  context: AudioContext,
  isPlaying: () => boolean,
) => {
  if (music?.context !== context) {
    const gain = context.createGain();
    gain.connect(context.destination);
    music = { context, gain, isPlaying };
    current = undefined;
  }
  // Each HUD mounts its own music player, and the newest is the live one
  music.isPlaying = isPlaying;

  return music.gain;
};

/**
 * Dip the music to `depth`, hold it for `holdS`, then let it back up.
 * `delayS` starts the dip later, to line up with a delayed sound.
 * Does nothing until the music is set up, or while it is not playing.
 */
export const duckMusic = (depth: number, holdS = 0, delayS = 0) => {
  if (!music) return;

  if (delayS > 0) {
    window.setTimeout(() => {
      // The sound this waits for is dropped if the game was muted meanwhile
      if (!isSoundSilenced()) duckMusic(depth, holdS);
    }, delayS * 1000);
    return;
  }

  const { context, gain, isPlaying } = music;
  // At full depth 1 there is nothing to dip
  if (depth >= 1 || context.state !== "running" || !isPlaying()) return;

  const now = context.currentTime;
  current = nextDuck(current, now, depth, holdS);

  const param = gain.gain;
  param.cancelScheduledValues(now);
  param.setValueAtTime(current.from, now);
  param.linearRampToValueAtTime(current.depth, now + DUCK_ATTACK_S);
  param.setTargetAtTime(1, current.releaseAt, DUCK_RELEASE_TAU_S);
};
