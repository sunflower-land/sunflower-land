import { SOUNDS } from "assets/sound-effects/soundEffects";
import { Howl } from "howler";
import { useEffect } from "react";
import {
  AUDIO_MUTED_EVENT,
  getAudioMutedSetting,
} from "lib/utils/hooks/useIsAudioMuted";
import { isSoundSilenced } from "lib/utils/soundGate";
import {
  type CueSpec,
  VARIATION,
  centsToRate,
  claimCue,
  noteControlSound,
  playVaried,
  pressLeadMs,
} from "lib/utils/soundVariation";

const { ui, resources, animals, buildings, misc } = SOUNDS;
const { tap, work, voice, steady } = VARIATION;

type UiCue = CueSpec & {
  src: string;
  loop?: boolean;
  /** A fixed pitch shift, for a cue that shares another cue's file. */
  centsOffset?: number;
  /**
   * The sound of a control being pressed [soundVariation]: "press" for a
   * Button or tab click, "control" for a HUD icon or a tapped building.
   */
  gesture?: "press" | "control";
};

/**
 * Levels follow one order: interface under farm work, work under what it
 * pays out. Each number also makes up for how loud its file is, so a quiet
 * file can carry a higher number than a loud one in the same class.
 */
const CUES = {
  // Interface: one family, within about 4 dB of each other
  open: { src: ui.hud, volume: 0.16, ...VARIATION.ui },
  close: { src: ui.close, volume: 0.14, ...VARIATION.ui },
  button: { src: ui.button, volume: 0.12, ...tap, gesture: "press" },
  // The button's own sound a little higher, so the two read as one family
  tab: {
    src: ui.button,
    volume: 0.11,
    ...tap,
    centsOffset: 300,
    gesture: "press",
  },
  inventory: { src: ui.inventory, volume: 0.14, ...tap, gesture: "control" },
  profile: { src: ui.profile, volume: 0.18, ...tap, gesture: "control" },
  sfl: { src: ui.sfl, volume: 0.15, ...tap, gesture: "control" },
  copypaste: { src: ui.copypaste, volume: 0.11, ...tap },
  travel: { src: ui.travel, volume: 0.3, ...tap },
  // Farm work and what it pays out
  harvest: { src: resources.harvest, volume: 0.24, ...work },
  plant: { src: resources.plant, volume: 0.25, ...work },
  chop: { src: resources.chop, volume: 0.23, ...work },
  tree_fall: { src: resources.tree_fall, volume: 0.45, ...work },
  mining: { src: resources.mining, volume: 0.21, ...work },
  mining_fall: { src: resources.mining_fall, volume: 0.22, ...work },
  // Animals
  morning_rooster: { src: animals.morning_rooster, volume: 0.15, ...voice },
  feed_animal: { src: animals.feed_animal, volume: 0.11, ...work },
  // Buildings and decorations
  barn: { src: buildings.barn, volume: 0.09, ...tap, gesture: "control" },
  observatory: {
    src: misc.mom_observatory_animation_sounds,
    volume: 0.12,
    ...steady,
    loop: true,
  },
} satisfies Record<string, UiCue>;

type SoundName = keyof typeof CUES;

const HOWLERS = Object.fromEntries(
  (Object.entries(CUES) as [SoundName, UiCue][]).map(
    ([name, { src, volume, loop, centsOffset = 0 }]) => [
      name,
      new Howl({
        src: [src],
        preload: false,
        volume,
        loop,
        // The fixed shift is the Howl's own pitch: a play that has to wait
        // for the file or the audio context then starts already shifted
        rate: centsToRate(centsOffset),
      }),
    ],
  ),
) as Record<SoundName, Howl>;

/**
 * Sounds load lazily. Mounting a useSound only registers its Howl; the
 * registered set is fetched and decoded on the player's first pointer or key
 * press (so a first click rarely waits on a fetch), and never while the game is
 * muted. play() loads anything still missing.
 */
const registered = new Set<Howl>();
let hasInteracted = false;

const loadRegistered = () => {
  if (!hasInteracted || getAudioMutedSetting()) return;

  registered.forEach((howl) => {
    if (howl.state() === "unloaded") howl.load();
  });
};

const onFirstInteraction = () => {
  hasInteracted = true;
  window.removeEventListener("pointerdown", onFirstInteraction, true);
  window.removeEventListener("keydown", onFirstInteraction, true);
  loadRegistered();
};

window.addEventListener("pointerdown", onFirstInteraction, true);
window.addEventListener("keydown", onFirstInteraction, true);
window.addEventListener(AUDIO_MUTED_EVENT, loadRegistered);

/**
 * Register a Howl that lives outside this hook (the Phaser farm's world
 * sounds) so it preloads with the rest on the first interaction.
 */
export const registerSound = (howl: Howl) => {
  registered.add(howl);
  loadRegistered();
};

export const useSound = (sound: SoundName) => {
  const howl = HOWLERS[sound];
  const cue: UiCue = CUES[sound];

  useEffect(() => {
    registered.add(howl);
    loadRegistered();
  }, [sound]);

  return {
    play: () => {
      if (isSoundSilenced()) return;

      if (cue.gesture) noteControlSound(cue.gesture === "press");
      // After a Button press this sound is the result, so it waits a beat.
      // A loop starts at once: stop() could not cancel a start still to come.
      const delayMs = cue.gesture || cue.loop ? 0 : pressLeadMs();
      if (!claimCue(sound, cue.throttleMs, delayMs)) return;

      playVaried(howl, cue, { centsOffset: cue.centsOffset, delayMs });
    },
    isPlaying: () => howl.playing(),
    stop: () => howl.stop(),
  };
};
