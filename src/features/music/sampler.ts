/**
 * Plays the band's recordings. Every sound the music makes is a recorded
 * note run through the audio graph: nothing in this file is an oscillator
 * or a noise buffer.
 *
 * `loadSamples` fetches and decodes the files once; the buffers it returns
 * can be played into any context, live or offline. A `Sampler` then plays
 * one note at a time into whatever node it is handed.
 */
import {
  RoundRobin,
  SAMPLE_INDEX,
  pickSource,
  playbackRate,
  type SampleIndex,
  type SampleNote,
} from "./samples";

/** The decoded recordings, by file name. */
export type SampleBank = ReadonlyMap<string, AudioBuffer>;

/** The rate the recordings are decoded at. A context at another rate plays
 *  them all the same. */
const DECODE_RATE = 48_000;

/** The join of a held note's loop is faded over this, or over as much as
 *  there is before the loop and inside it. */
const LOOP_FADE_S = 0.08;

/** A touch at or above this is played as it was recorded. */
const OPEN_VELOCITY = 0.9;
/** Octaves of top end the softest touch loses. Few: the pick or the nail
 *  on the string is what makes a plucked note sound played. */
const SOFT_OCTAVES = 1.4;
const OPEN_TOP_HZ = 18_000;

/** How long a finger takes to stop a string, a held note to come up and to
 *  be let go, when the note does not say. */
const DEFAULT_RELEASE_S = 0.08;
const DEFAULT_ATTACK_S = 0.02;

/** After this many time constants a fade is far below hearing. */
const FADE_CONSTANTS = 7;

/** How alike two stretches of a recording are, from 0 for unrelated to 1
 *  for the same wave: their correlation, with anything below 0 as 0. */
function likeness(
  samples: Float32Array,
  from: number,
  other: number,
  length: number,
): number {
  let meanA = 0;
  let meanB = 0;

  for (let i = 0; i < length; i++) {
    meanA += samples[from + i];
    meanB += samples[other + i];
  }
  meanA /= length;
  meanB /= length;

  let both = 0;
  let powerA = 0;
  let powerB = 0;

  for (let i = 0; i < length; i++) {
    const a = samples[from + i] - meanA;
    const b = samples[other + i] - meanB;

    both += a * b;
    powerA += a * a;
    powerB += b * b;
  }

  const scale = Math.sqrt(powerA * powerB);
  return scale > 0 ? Math.min(1, Math.max(0, both / scale)) : 1;
}

/**
 * Blends the end of a loop into what comes just before its start, in place,
 * so that when playback jumps from `endFrame` back to `startFrame` the
 * sample before the jump is the one that precedes `startFrame` in the
 * recording. The join is then as smooth as the recording itself.
 *
 * The blend keeps its level all the way across. Two stretches in step with
 * each other add up as they are, but breath and bow noise are never in
 * step and a plain blend of them sags in the middle, which is heard as a
 * pulse every time the loop goes round. So the blend is lifted by as much
 * as the two stretches are unlike.
 */
export function crossfadeLoop(
  samples: Float32Array,
  startFrame: number,
  endFrame: number,
  fadeFrames: number,
): void {
  const fade = Math.min(fadeFrames, startFrame, endFrame - startFrame);
  if (fade <= 0) return;

  const alike = likeness(samples, endFrame - fade, startFrame - fade, fade);

  for (let i = 0; i < fade; i++) {
    // From wholly the loop's own end to wholly the lead-in to its start.
    const mix = (i + 1) / fade;
    const keep = 1 - mix;
    const tail = endFrame - fade + i;
    const lead = startFrame - fade + i;
    const level = Math.sqrt(keep * keep + mix * mix + 2 * keep * mix * alike);

    samples[tail] = (samples[tail] * keep + samples[lead] * mix) / level;
  }
}

/** What becomes of one note once it has been started. */
export interface NotePlan {
  /** The stretch a held note goes round, in seconds of its recording. */
  loop?: { start: number; end: number };
  /** Seconds a held note takes to come up; a struck one starts at once. */
  attackS?: number;
  /** When the note starts to die away, on the clock it was started on.
   *  Nothing for a note that is left to ring to the end of its recording. */
  fadeAt?: number;
  /** When its player is stopped, well after it has died away. */
  stopAt?: number;
}

/**
 * Decides how a note is played from the kind of recording it is. A held
 * note comes up, goes round its loop for as long as it is written and is
 * let go at its end. A plucked one is damped at its written end if it is
 * still ringing then, and otherwise left alone. Percussion plays through.
 * `rungOutS` is how long the recording lasts at the speed it is played.
 */
export function planNote(
  source: Pick<SampleNote, "kind" | "loopStartS" | "loopEndS">,
  note: Pick<SamplerNote, "time" | "seconds" | "attackS" | "releaseS">,
  rungOutS: number,
): NotePlan {
  const end = note.time + note.seconds;
  const releaseS = note.releaseS ?? DEFAULT_RELEASE_S;
  const fading = { fadeAt: end, stopAt: end + releaseS * FADE_CONSTANTS };

  if (source.kind === "sustain") {
    const looped =
      source.loopStartS !== undefined && source.loopEndS !== undefined
        ? { loop: { start: source.loopStartS, end: source.loopEndS } }
        : {};

    return {
      ...looped,
      attackS: Math.min(note.attackS ?? DEFAULT_ATTACK_S, note.seconds / 2),
      ...fading,
    };
  }

  // A string stopped before it has rung out is damped, not cut.
  return source.kind === "pluck" && end < note.time + rungOutS ? fading : {};
}

/** Where a soft note's top end rolls away: a string touched lightly is
 *  duller, but only a little. Nothing for a firm note. */
export function softTopHz(velocity: number): number | undefined {
  if (velocity >= OPEN_VELOCITY) return undefined;

  const softness = (OPEN_VELOCITY - Math.max(0, velocity)) / OPEN_VELOCITY;
  return OPEN_TOP_HZ / 2 ** (softness * SOFT_OCTAVES);
}

async function loadSample(
  ctx: BaseAudioContext,
  baseUrl: string,
  note: SampleNote,
): Promise<AudioBuffer> {
  const url = `${baseUrl.replace(/\/$/, "")}/${note.file}`;
  const response = await fetch(url);

  if (!response.ok) throw new Error(`${response.status} from ${url}`);

  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(await response.arrayBuffer());
  } catch {
    throw new Error(`${url} is not audio that can be decoded`);
  }

  if (note.loopStartS !== undefined && note.loopEndS !== undefined) {
    if (note.loopEndS > buffer.duration) {
      throw new Error(
        `its loop ends at ${note.loopEndS}s but the file is ${buffer.duration.toFixed(3)}s long`,
      );
    }

    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      crossfadeLoop(
        buffer.getChannelData(channel),
        Math.round(note.loopStartS * buffer.sampleRate),
        Math.round(note.loopEndS * buffer.sampleRate),
        Math.round(LOOP_FADE_S * buffer.sampleRate),
      );
    }
  }

  return buffer;
}

/**
 * Fetches and decodes every recording the index names from `baseUrl`. If
 * any one is missing or will not decode, this rejects and names them all:
 * the music is never played with an instrument short.
 */
export async function loadSamples(
  baseUrl: string,
  index: SampleIndex = SAMPLE_INDEX,
): Promise<SampleBank> {
  const ctx = new OfflineAudioContext(1, 1, DECODE_RATE);
  const notes = Object.values(index).flat();
  const loaded = await Promise.allSettled(
    notes.map((note) => loadSample(ctx, baseUrl, note)),
  );
  const bank = new Map<string, AudioBuffer>();
  const failures: string[] = [];

  loaded.forEach((result, i) => {
    if (result.status === "fulfilled") {
      bank.set(notes[i].file, result.value);
    } else {
      const reason =
        result.reason instanceof Error
          ? result.reason.message
          : String(result.reason);
      failures.push(`${notes[i].file} (${reason})`);
    }
  });

  if (failures.length > 0) {
    throw new Error(
      `The music's recordings did not all load from ${baseUrl}: ${failures.join("; ")}`,
    );
  }

  return bank;
}

/** One note for the sampler to play. */
export interface SamplerNote {
  /** A name in the sample index. One the index does not have throws. */
  instrument: string;
  /** The MIDI note to sound; ignored by percussion. */
  midi: number;
  /** When the note starts, on the context's clock. */
  time: number;
  /**
   * The note's written length in seconds. A held note is let go at its
   * end. A plucked one rings on past it by `releaseS`, or to the end of
   * its recording if this is `Infinity`. Percussion ignores it.
   */
  seconds: number;
  /** The linear gain of a recording played at full touch. */
  gain: number;
  /** The touch, 0 to 1: a soft note is quieter and a little duller. The
   *  gain already includes it; this sets only the tone. */
  velocity: number;
  /** Cents the note is out of tune by. */
  detuneCents?: number;
  /** Semitones below itself the note is slid into from. */
  glide?: number;
  /** Seconds the slide takes. */
  glideS?: number;
  /** Seconds a held note takes to come up. */
  attackS?: number;
  /** The time constant of the fade once the note is let go or stopped. */
  releaseS?: number;
}

/** What a sampler has been asked for, to check a recording against. */
export interface SamplerStats {
  notes: number;
  /** The furthest any note was from its recording, in semitones, and the
   *  instrument that played it. */
  furthestStretch: number;
  furthestInstrument: string;
}

export class Sampler {
  readonly stats: SamplerStats = {
    notes: 0,
    furthestStretch: 0,
    furthestInstrument: "",
  };

  private readonly robin: RoundRobin;

  /** `seed` decides where each note's takes begin their round. */
  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly bank: SampleBank,
    seed: number,
    private readonly index: SampleIndex = SAMPLE_INDEX,
  ) {
    this.robin = new RoundRobin(seed >>> 0);
  }

  /** An instrument's recordings, or an error naming what is missing. */
  notesOf(instrument: string): readonly SampleNote[] {
    const notes = this.index[instrument];

    if (!notes || notes.length === 0) {
      throw new Error(`The music has no recordings of "${instrument}".`);
    }

    for (const { file } of notes) {
      if (!this.bank.has(file)) {
        throw new Error(
          `The recording ${file} of "${instrument}" was not loaded.`,
        );
      }
    }

    return notes;
  }

  /** Plays one note into `output`. */
  play(note: SamplerNote, output: AudioNode): void {
    const { ctx } = this;
    const notes = this.notesOf(note.instrument);
    const hit = notes[0].kind === "hit";
    const midi = hit ? 0 : note.midi;
    const source = pickSource(note.instrument, notes, midi, this.robin);
    const buffer = this.bank.get(source.file) as AudioBuffer;
    const rate = playbackRate(source, midi, note.detuneCents ?? 0);
    const { time } = note;

    this.count(note.instrument, midi - source.midi);

    const player = new AudioBufferSourceNode(ctx, {
      buffer,
      playbackRate: rate,
    });
    const amp = new GainNode(ctx, { gain: 0 });
    const top = softTopHz(note.velocity);

    if (top === undefined) {
      player.connect(amp);
    } else {
      player
        .connect(
          new BiquadFilterNode(ctx, {
            type: "lowpass",
            frequency: top,
            Q: 0.5,
          }),
        )
        .connect(amp);
    }
    amp.connect(output);

    const glide = note.glide ?? 0;
    if (glide > 0) {
      // Three time constants bring the slide within a twentieth of the way.
      player.playbackRate.setValueAtTime(rate * 2 ** (-glide / 12), time);
      player.playbackRate.setTargetAtTime(rate, time, (note.glideS ?? 0.1) / 3);
    }

    const releaseS = note.releaseS ?? DEFAULT_RELEASE_S;
    const plan = planNote(source, note, buffer.duration / rate);

    if (plan.loop) {
      player.loop = true;
      player.loopStart = plan.loop.start;
      player.loopEnd = plan.loop.end;
    }

    if (plan.attackS === undefined) {
      amp.gain.setValueAtTime(note.gain, time);
    } else {
      amp.gain.setValueAtTime(0, time);
      amp.gain.linearRampToValueAtTime(note.gain, time + plan.attackS);
    }

    player.start(time);

    if (plan.fadeAt !== undefined && plan.stopAt !== undefined) {
      amp.gain.setTargetAtTime(0, plan.fadeAt, releaseS);
      player.stop(plan.stopAt);
    }
  }

  private count(instrument: string, stretch: number): void {
    this.stats.notes++;

    if (Math.abs(stretch) > Math.abs(this.stats.furthestStretch)) {
      this.stats.furthestStretch = stretch;
      this.stats.furthestInstrument = instrument;
    }
  }
}
