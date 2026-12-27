/**
 * Records a song, for `yarn music:bounce`: the lab's composer and band run
 * into an offline context, so a file is the live music note for note, made
 * faster than it plays. The band's recordings are loaded first, with
 * `loadBank`; nothing is recorded without them.
 */
import {
  barSeconds,
  createRng,
  type Performance,
  type Voice,
} from "../composer";
import { scheduleBar } from "../player";
import { writeSong } from "../recital";
import { Band } from "../band";
import { Sampler, loadSamples, type SampleBank } from "../sampler";
import { SAMPLE_INDEX, playableRange } from "../samples";
import { TRACK_TAIL_S, type ThemeName } from "../tracks";

const SAMPLE_RATE = 48_000;

/** The files are mono, as the game's music has been: the band's places
 *  between the speakers are folded together. Two records them in stereo. */
const RECORDING_CHANNELS = 1;

/** Low enough that the loudest moment stays well inside full scale. The
 *  script sets the file's final loudness. */
const RECORDING_VOLUME = 0.5;

/** How far ahead of its bar line a bar is handed to the band. Handed over
 *  all at once, a song is tens of thousands of nodes walked on every block. */
const SCHEDULE_AHEAD_S = 0.25;

/** One message to the script cannot carry a whole song. */
const SLICE_BYTES = 6 * 1024 * 1024;

/** Stirred into the song's seed for the band's touch. */
const TOUCH_SALT = 0x5eed;

export interface BouncedSong {
  sampleRate: number;
  bars: number;
  seconds: number;
  channels: number;
  peak: number;
  /** How many `__musicBounceSlice` calls fetch the 16-bit samples, which
   *  are interleaved when there is more than one channel. */
  slices: number;
  /** The furthest any note was pitched from its recording, in semitones,
   *  and the recorded instrument that played it. */
  furthestStretch: number;
  furthestInstrument: string;
}

/** A scale played plainly by one recorded instrument, to check its tuning. */
export interface BouncedScale {
  sampleRate: number;
  channels: number;
  /** The notes played, one every `stepS` seconds from the start. */
  midis: number[];
  stepS: number;
  slices: number;
}

/** How a scale's notes are spaced and held, in seconds. */
const SCALE_STEP_S = 1.5;
const SCALE_NOTE_S = 1.1;

let pcm = new Uint8Array(0);
let loading: Promise<SampleBank> | undefined;
let bank: SampleBank | undefined;

/** Fetches the band's recordings from `baseUrl`, once. Rejects, naming the
 *  files, if any is missing or will not decode. */
export function loadBank(baseUrl: string): Promise<SampleBank> {
  loading ??= loadSamples(baseUrl).then(
    (loaded) => (bank = loaded),
    (error) => {
      loading = undefined;
      throw error;
    },
  );
  return loading;
}

function loadedBank(): SampleBank {
  if (!bank) {
    throw new Error("The recordings are not loaded: call __musicLoad first.");
  }
  return bank;
}

/** Keeps a rendering as 16-bit samples for the script to fetch in slices,
 *  and returns its peak and how many slices there are. */
function keep(rendered: AudioBuffer): { peak: number; slices: number } {
  const channels = Array.from({ length: rendered.numberOfChannels }, (_, i) =>
    rendered.getChannelData(i),
  );
  const samples = new Int16Array(rendered.length * channels.length);
  let peak = 0;

  channels.forEach((channel, offset) => {
    for (let i = 0; i < channel.length; i++) {
      peak = Math.max(peak, Math.abs(channel[i]));
      samples[i * channels.length + offset] = Math.round(
        Math.max(-1, Math.min(1, channel[i])) * 32767,
      );
    }
  });

  pcm = new Uint8Array(samples.buffer);
  return { peak, slices: Math.ceil(pcm.length / SLICE_BYTES) };
}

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
  const ctx = new OfflineAudioContext(RECORDING_CHANNELS, frames, SAMPLE_RATE);
  const band = new Band(
    ctx,
    ctx.destination,
    RECORDING_VOLUME,
    loadedBank(),
    createRng((song ^ TOUCH_SALT) >>> 0),
  );

  let start = 0;
  // A bar that cannot be handed to the band must not leave the rendering
  // suspended for good: the first failure is kept, the rendering is let
  // run on, and the failure is thrown once it is done.
  let failure: unknown;

  for (const bar of bars) {
    const notes = scheduleBar(bar, start).filter(
      ({ event }) => !only || only.includes(event.voice),
    );
    const play = () => {
      if (failure !== undefined) return;

      try {
        notes.forEach(({ event, level, time, seconds: length }) =>
          band.play(event, level, time, length),
        );
      } catch (error) {
        failure = error;
      }
    };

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

  const rendered = await ctx.startRendering();
  if (failure !== undefined) throw failure;

  const { peak, slices } = keep(rendered);
  const { furthestStretch, furthestInstrument } = band.sampler.stats;

  return {
    sampleRate: SAMPLE_RATE,
    bars: bars.length,
    seconds,
    channels: RECORDING_CHANNELS,
    peak,
    slices,
    furthestStretch,
    furthestInstrument,
  };
}

/**
 * Every semitone a recorded instrument can play, one after another, with
 * no room, no echo and no looseness: what the sampler alone makes of the
 * index, for measuring each note's pitch against the one asked for.
 */
async function scale(instrument: string): Promise<BouncedScale> {
  const range = playableRange(SAMPLE_INDEX[instrument] ?? []);
  if (!range) throw new Error(`"${instrument}" has no pitched recordings.`);

  const midis = Array.from(
    { length: range.high - range.low + 1 },
    (_, i) => range.low + i,
  );
  const frames = Math.ceil(midis.length * SCALE_STEP_S * SAMPLE_RATE);
  const ctx = new OfflineAudioContext(1, frames, SAMPLE_RATE);
  const sampler = new Sampler(ctx, loadedBank(), 0);

  midis.forEach((midi, i) =>
    sampler.play(
      {
        instrument,
        midi,
        time: i * SCALE_STEP_S,
        seconds: SCALE_NOTE_S,
        gain: 0.8,
        velocity: 1,
        releaseS: 0.02,
      },
      ctx.destination,
    ),
  );

  const { slices } = keep(await ctx.startRendering());

  return {
    sampleRate: SAMPLE_RATE,
    channels: 1,
    midis,
    stepS: SCALE_STEP_S,
    slices,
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
    /** Resolves once every recording is loaded from the folder given. */
    __musicLoad?: (baseUrl: string) => Promise<number>;
    __musicBounce?: typeof bounce;
    __musicScale?: typeof scale;
    __musicBounceSlice?: typeof slice;
  }
}

window.__musicLoad = async (baseUrl) => (await loadBank(baseUrl)).size;
window.__musicBounce = bounce;
window.__musicScale = scale;
window.__musicBounceSlice = slice;
