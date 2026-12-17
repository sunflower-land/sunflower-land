/**
 * Records a song, for `yarn music:bounce`: the lab's composer and synth run
 * into an offline context, so a file is the live music note for note, made
 * faster than it plays.
 */
import {
  barSeconds,
  createRng,
  type Performance,
  type Voice,
} from "../composer";
import { scheduleBar } from "../player";
import { writeSong } from "../recital";
import { Synth } from "../synth";
import { TRACK_TAIL_S, type ThemeName } from "../tracks";

const SAMPLE_RATE = 48_000;

/** Low enough that the loudest moment stays well inside full scale. The
 *  script sets the file's final loudness. */
const RECORDING_VOLUME = 0.5;

/** How far ahead of its bar line a bar is handed to the synth. Handed over
 *  all at once, a song is tens of thousands of nodes walked on every block. */
const SCHEDULE_AHEAD_S = 0.25;

/** One message to the script cannot carry a whole song. */
const SLICE_BYTES = 6 * 1024 * 1024;

/** Stirred into the song's seed for the synth's touch and noise. */
const TOUCH_SALT = 0x5eed;

export interface BouncedSong {
  sampleRate: number;
  bars: number;
  seconds: number;
  peak: number;
  /** How many `__musicBounceSlice` calls fetch the 16-bit mono samples. */
  slices: number;
}

let pcm = new Uint8Array(0);

/** `only` records some of the voices, to balance the mix; `performance`
 *  records one turn alone instead of what the game plays. */
async function bounce(
  theme: ThemeName,
  song: number,
  only?: Voice[],
  performance?: Performance,
): Promise<BouncedSong> {
  const bars = writeSong(theme, song, performance);
  const seconds =
    bars.reduce((total, bar) => total + barSeconds(bar), 0) + TRACK_TAIL_S;
  const frames = Math.ceil(seconds * SAMPLE_RATE);
  const ctx = new OfflineAudioContext(1, frames, SAMPLE_RATE);
  const synth = new Synth(
    ctx,
    ctx.destination,
    RECORDING_VOLUME,
    createRng((song ^ TOUCH_SALT) >>> 0),
  );

  let start = 0;

  for (const bar of bars) {
    const notes = scheduleBar(bar, start).filter(
      ({ event }) => !only || only.includes(event.voice),
    );
    const play = () =>
      notes.forEach(({ event, level, time, seconds: length }) =>
        synth.play(event, level, time, length),
      );

    if (start < SCHEDULE_AHEAD_S) {
      play();
    } else {
      void ctx.suspend(start - SCHEDULE_AHEAD_S).then(() => {
        play();
        return ctx.resume();
      });
    }

    start += barSeconds(bar);
  }

  const mono = (await ctx.startRendering()).getChannelData(0);
  const samples = new Int16Array(frames);
  let peak = 0;

  for (let i = 0; i < frames; i++) {
    peak = Math.max(peak, Math.abs(mono[i]));
    samples[i] = Math.round(Math.max(-1, Math.min(1, mono[i])) * 32767);
  }

  pcm = new Uint8Array(samples.buffer);

  return {
    sampleRate: SAMPLE_RATE,
    bars: bars.length,
    seconds,
    peak,
    slices: Math.ceil(pcm.length / SLICE_BYTES),
  };
}

function slice(index: number): string {
  const bytes = pcm.subarray(index * SLICE_BYTES, (index + 1) * SLICE_BYTES);
  let binary = "";

  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }

  return btoa(binary);
}

declare global {
  interface Window {
    __musicBounce?: typeof bounce;
    __musicBounceSlice?: typeof slice;
  }
}

window.__musicBounce = bounce;
window.__musicBounceSlice = slice;
