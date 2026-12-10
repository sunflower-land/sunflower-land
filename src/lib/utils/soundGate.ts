import { Howler } from "howler";
import {
  AUDIO_MUTED_EVENT,
  getAudioMutedSetting,
} from "lib/utils/hooks/useIsAudioMuted";

/**
 * While the game is muted or the tab is hidden, sound effects are skipped and
 * Howler's AudioContext is kept suspended. Howler.mute() only zeroes the master
 * gain, and Howler's own idle suspend is cancelled by the first tap, so without
 * this a muted game holds a running AudioContext for the whole session.
 *
 * Resuming stays Howler's job: the next play() after unmuting resumes the
 * context (as it does after Howler's 30s idle suspend). The one exception is a
 * sound that was already playing, e.g. a loop, which is resumed straight away.
 */

// Howler 2.2.x internals: its own copy of the context state, which play() reads
// to decide whether to resume.
type HowlerInternals = {
  state: "running" | "suspending" | "suspended" | "resuming";
  _resumeAfterSuspend?: boolean;
  _autoResume: () => void;
  _howls: { _webAudio: boolean; _sounds: { _paused: boolean }[] }[];
};
const howler = Howler as unknown as HowlerInternals;

// Howler's unlock handler resumes the context on the first tap or key press and
// only finishes once its silent buffer has played, so a re-suspend waits a
// moment rather than leaving the unlock to retry on every tap.
const RESUSPEND_DELAY_MS = 500;

let muted = getAudioMutedSetting();
let hidden = document.visibilityState === "hidden";
let watchedContext: AudioContext | null = null;
let suspendTimer: number | undefined;

/** True while sound effects should neither load nor play. */
export const isSoundSilenced = () => muted || hidden;

const isAnySoundPlaying = () =>
  howler._howls.some(
    (howl) => howl._webAudio && howl._sounds.some((sound) => !sound._paused),
  );

const suspend = () => {
  const context = Howler.ctx;
  if (!context || context.state !== "running" || !isSoundSilenced()) return;

  // Mirrors Howler's own _autoSuspend so a play() mid-suspend still resumes.
  howler.state = "suspending";
  const onSuspended = () => {
    howler.state = "suspended";
    if (howler._resumeAfterSuspend) {
      delete howler._resumeAfterSuspend;
      howler._autoResume();
    }
  };
  context.suspend().then(onSuspended, onSuspended);
};

const scheduleSuspend = (delay: number) => {
  window.clearTimeout(suspendTimer);
  suspendTimer = window.setTimeout(suspend, delay);
};

const watchContext = () => {
  const context = Howler.ctx;
  if (!context || context === watchedContext) return;

  watchedContext = context;
  context.addEventListener("statechange", () => {
    if (context.state === "running" && isSoundSilenced()) {
      scheduleSuspend(RESUSPEND_DELAY_MS);
    }
  });
};

const sync = () => {
  watchContext();

  if (isSoundSilenced()) {
    scheduleSuspend(0);
    return;
  }

  window.clearTimeout(suspendTimer);
  if (isAnySoundPlaying()) howler._autoResume();
};

window.addEventListener(AUDIO_MUTED_EVENT, (event) => {
  muted = (event as CustomEvent<boolean>).detail;
  sync();
});

document.addEventListener("visibilitychange", () => {
  hidden = document.visibilityState === "hidden";
  sync();
});

// Howler creates its AudioContext with the first Howl, which the modules that
// import this one construct right after it loads.
window.setTimeout(sync, 0);
