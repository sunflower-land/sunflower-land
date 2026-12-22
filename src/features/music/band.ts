/**
 * The soundtrack's band: real instruments, recorded a note at a time and
 * played back by the sampler (`sampler.ts`). Nothing here makes a sound of
 * its own. This file seats the players - who plays which of the composer's
 * parts, how loud, where between the speakers and how deep in the room -
 * and gives them hands: each note is a few cents off and a moment late or
 * early, as it would be from a person.
 *
 * A band is handed its context and the node it leaves through, so the lab
 * plays it live and the recorder runs the same code offline.
 */
import type { NoteEvent, Voice } from "./composer";
import { Sampler, type SampleBank } from "./sampler";
import { SAMPLE_INDEX, type SampleIndex } from "./samples";
import type { Instrument } from "./themes";

/** One player's place in the band. */
interface Seat {
  /** The recorded instrument, by its name in the sample index. */
  sample: string;
  /** The gain of a note played at full touch. */
  level: number;
  /** Where the player sits: -1 hard left, 1 hard right. */
  pan: number;
  /** How much of the instrument is heard in the room. */
  room: number;
  /** How slowly a plucked note dies once its written length is up, or a
   *  held one once it is let go. A string is seldom stopped, only left. */
  releaseS: number;
  /** Seconds a held note takes to come up. */
  attackS?: number;
  /** Above this the recording is mostly breath and bow hiss, and is rolled
   *  away. */
  topHz?: number;
}

/**
 * Who plays each instrument the composer writes for. Each is a recorded
 * instrument of the same name; one the index does not have stops the music
 * with an error rather than playing without it.
 */
export const SEATS: Record<Instrument, Seat> = {
  guitar: {
    sample: "guitar",
    level: 0.5,
    pan: -0.2,
    room: 0.22,
    releaseS: 0.5,
  },
  bass: { sample: "bass", level: 0.66, pan: 0, room: 0.05, releaseS: 0.18 },
  mandolin: {
    sample: "mandolin",
    level: 0.34,
    pan: 0.3,
    room: 0.25,
    releaseS: 0.3,
  },
  banjo: { sample: "banjo", level: 0.29, pan: 0.4, room: 0.2, releaseS: 0.14 },
  piano: { sample: "piano", level: 0.43, pan: -0.35, room: 0.3, releaseS: 0.4 },
  fiddle: {
    sample: "fiddle",
    level: 0.215,
    pan: 0.25,
    room: 0.3,
    releaseS: 0.07,
    attackS: 0.045,
    topHz: 9000,
  },
  accordion: {
    sample: "accordion",
    level: 0.21,
    pan: -0.15,
    room: 0.3,
    releaseS: 0.1,
    attackS: 0.06,
  },
  harmonica: {
    sample: "harmonica",
    level: 0.18,
    pan: 0.2,
    room: 0.3,
    releaseS: 0.06,
    attackS: 0.035,
    topHz: 6500,
  },
  shaker: {
    sample: "shaker",
    level: 0.105,
    pan: -0.4,
    room: 0.2,
    releaseS: 0.1,
  },
  woodblock: {
    sample: "woodblock",
    level: 0.12,
    pan: 0.35,
    room: 0.25,
    releaseS: 0.1,
  },
  clap: { sample: "clap", level: 0.16, pan: 0.1, room: 0.3, releaseS: 0.1 },
  tambourine: {
    sample: "tambourine",
    level: 0.08,
    pan: 0.45,
    room: 0.25,
    releaseS: 0.1,
  },
  kick: { sample: "kick", level: 0.44, pan: 0, room: 0.12, releaseS: 0.1 },
  brush: {
    sample: "brush",
    level: 0.12,
    pan: -0.25,
    room: 0.25,
    releaseS: 0.1,
  },
  rim: { sample: "rim", level: 0.11, pan: 0.3, room: 0.25, releaseS: 0.1 },
  washboard: {
    sample: "washboard",
    level: 0.09,
    pan: -0.45,
    room: 0.2,
    releaseS: 0.1,
  },
  stomp: { sample: "stomp", level: 0.24, pan: -0.1, room: 0.2, releaseS: 0.1 },
  spoons: { sample: "spoons", level: 0.09, pan: 0.5, room: 0.2, releaseS: 0.1 },
};

/** Where each part sits in the mix. The long notes under the band and the
 *  slow line under the tune are well back. */
const VOICE_LEVEL: Record<Voice, number> = {
  lead: 1.3,
  answer: 1,
  counter: 0.6,
  guitar: 0.85,
  thumb: 0.85,
  piano: 0.65,
  bed: 0.5,
  bass: 1,
  banjo: 1,
  drums: 1.6,
};

/** How late a note may land, how unevenly it is touched and how far out of
 *  tune: hands, not a sequencer. The percussion keeps tighter time. */
const LOOSENESS_S = 0.008;
const PERCUSSION_LOOSENESS_S = 0.005;
const TOUCH_SPREAD = 0.14;
const DETUNE_CENTS = 4;

/** The time a strumming hand takes from one string to the next: slow
 *  enough that a chord is heard to open, a string at a time. */
const STRUM_S = 0.026;

/** How long a slide takes for each semitone, and the least and the most it
 *  takes whatever its width. */
const SLIDE_S_PER_SEMITONE = 0.045;
const SLIDE_MIN_S = 0.08;
const SLIDE_MAX_S = 0.2;

/** A faint echo a dotted quarter behind the tune and its answer, in time
 *  with the song, each repeat duller and well under the last: a porch with
 *  a hillside across the yard, not an effect. */
const ECHO_BEATS = 0.75;
const ECHO_FEEDBACK = 0.2;
const ECHO_DAMP_HZ = 2200;
const ECHO_MAX_S = 1;
const ECHO_ROOM = 0.35;
const ECHO_SEND: Record<Voice, number> = {
  lead: 0.07,
  answer: 0.09,
  counter: 0,
  guitar: 0,
  thumb: 0,
  piano: 0.04,
  bed: 0,
  bass: 0,
  banjo: 0,
  drums: 0,
};

/** A wooden room of moderate size, soft at the edges. */
const ROOM_SECONDS = 1.6;

/** Below this nothing is wanted: it is rumble on a big speaker, nothing on
 *  a small one, and where any hum in a recording lies. */
const LOW_CUT_HZ = 60;

const RELEASE_TAU_S = 0.07;
const UNPLUG_MS = 800;

const clampTo = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

export class Band {
  /** The sampler the band plays through, for what it has been asked. */
  readonly sampler: Sampler;

  private readonly master: GainNode;
  private readonly bus: AudioNode;
  private readonly room: ConvolverNode;
  private readonly echo: DelayNode;
  private readonly echoInput: GainNode;
  private readonly inputs = new Map<string, AudioNode>();
  private beatS = 0;

  /**
   * `bank` is the recordings, from `loadSamples`. `random` is the band's
   * hands: seeded, a song comes out the same each time it is recorded.
   * Throws if any seat's instrument has no recordings.
   */
  constructor(
    readonly ctx: BaseAudioContext,
    destination: AudioNode,
    volume: number,
    bank: SampleBank,
    private readonly random: () => number = Math.random,
    index: SampleIndex = SAMPLE_INDEX,
  ) {
    this.sampler = new Sampler(
      ctx,
      bank,
      Math.floor(this.random() * 2 ** 32),
      index,
    );
    for (const { sample } of Object.values(SEATS)) this.sampler.notesOf(sample);

    const lowCut = new BiquadFilterNode(ctx, {
      type: "highpass",
      frequency: LOW_CUT_HZ,
      Q: 0.6,
    });
    // Both are light. Leant on harder, every kick and bass note pulls a
    // held fiddle or accordion note down with it and lets it up again,
    // and the pick is taken off the front of every plucked note.
    const glue = new DynamicsCompressorNode(ctx, {
      threshold: -18,
      knee: 12,
      ratio: 1.5,
      attack: 0.03,
      release: 0.3,
    });
    // Only the tallest fronts, where several players land together.
    const catcher = new DynamicsCompressorNode(ctx, {
      threshold: -8,
      knee: 6,
      ratio: 3,
      attack: 0.004,
      release: 0.1,
    });
    this.master = new GainNode(ctx, { gain: volume });
    lowCut.connect(glue).connect(catcher).connect(this.master);
    this.master.connect(destination);
    this.bus = lowCut;

    this.room = new ConvolverNode(ctx, { buffer: this.createRoom() });
    this.room.connect(this.bus);

    // The echo goes round through its own damping, so each repeat loses
    // some top end as well as some level.
    this.echoInput = new GainNode(ctx);
    this.echo = new DelayNode(ctx, { maxDelayTime: ECHO_MAX_S });
    const damp = new BiquadFilterNode(ctx, {
      type: "lowpass",
      frequency: ECHO_DAMP_HZ,
      Q: 0.5,
    });
    this.echoInput.connect(this.echo).connect(damp);
    damp.connect(new GainNode(ctx, { gain: ECHO_FEEDBACK })).connect(this.echo);
    damp.connect(this.bus);
    damp.connect(new GainNode(ctx, { gain: ECHO_ROOM })).connect(this.room);
  }

  setVolume(volume: number): void {
    this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.03);
  }

  /**
   * Plays one of the composer's notes. `time` is where the note is written
   * on the context's clock and `seconds` its written length; `level` is
   * the theme's own trim.
   */
  play(event: NoteEvent, level: number, time: number, seconds: number): void {
    const seat = SEATS[event.instrument];
    const touch = 1 - TOUCH_SPREAD / 2 + TOUCH_SPREAD * this.random();
    const weight = VOICE_LEVEL[event.voice] * event.velocity * level * touch;
    const loose = event.midi > 0 ? LOOSENESS_S : PERCUSSION_LOOSENESS_S;
    // A strum is one hand, so its strings share the timing of the first.
    const start =
      time +
      (event.strum > 0
        ? LOOSENESS_S / 2 + event.strum * STRUM_S
        : this.random() * loose);
    const detuneCents = (this.random() - 0.5) * 2 * DETUNE_CENTS;

    this.keepTime(seconds / event.beats, time);
    this.sampler.play(
      {
        instrument: seat.sample,
        midi: event.midi,
        time: start,
        seconds,
        gain: seat.level * weight,
        velocity: event.velocity,
        detuneCents,
        glide: event.glide,
        glideS: clampTo(
          event.glide * SLIDE_S_PER_SEMITONE,
          SLIDE_MIN_S,
          SLIDE_MAX_S,
        ),
        attackS: seat.attackS,
        releaseS: seat.releaseS,
      },
      this.inputFor(event.instrument, event.voice),
    );
  }

  /** Fade out and unplug. Notes already scheduled run on into the closed
   *  gain, so nothing is cut while it sounds. */
  release(): void {
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, RELEASE_TAU_S);
    setTimeout(() => this.master.disconnect(), UNPLUG_MS);
  }

  /** The echo follows the song's beat. Only a change of song moves it. */
  private keepTime(beatS: number, time: number): void {
    if (!Number.isFinite(beatS) || Math.abs(beatS - this.beatS) < 1e-6) return;

    const delay = Math.min(ECHO_MAX_S, ECHO_BEATS * beatS);
    if (this.beatS === 0) this.echo.delayTime.value = delay;
    else this.echo.delayTime.setValueAtTime(delay, time);
    this.beatS = beatS;
  }

  /** A player's place between the speakers, in the room and in the echo.
   *  An instrument echoes by the part it is playing, so it has a way in
   *  for each. */
  private inputFor(name: Instrument, voice: Voice): AudioNode {
    const echo = ECHO_SEND[voice];
    const key = `${name}:${echo}`;
    const existing = this.inputs.get(key);
    if (existing) return existing;

    const { ctx } = this;
    const { pan, room, topHz } = SEATS[name];
    const input = new GainNode(ctx);
    const toned = topHz
      ? input.connect(
          new BiquadFilterNode(ctx, {
            type: "lowpass",
            frequency: topHz,
            Q: 0.6,
          }),
        )
      : input;
    const placed = toned.connect(new StereoPannerNode(ctx, { pan }));

    placed.connect(this.bus);
    placed.connect(new GainNode(ctx, { gain: room })).connect(this.room);
    if (echo > 0) {
      placed.connect(new GainNode(ctx, { gain: echo })).connect(this.echoInput);
    }
    this.inputs.set(key, input);
    return input;
  }

  /** The room's impulse response: a small room with soft walls, which
   *  darkens as it dies away. It is only ever heard as the recordings'
   *  reverberation, never by itself. */
  private createRoom(): AudioBuffer {
    const { ctx } = this;
    const length = Math.floor(ctx.sampleRate * ROOM_SECONDS);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let smoothed = 0;

      for (let i = 0; i < length; i++) {
        const progress = i / length;
        const damping = 0.45 + 0.5 * progress;
        smoothed = smoothed * damping + (this.random() * 2 - 1) * (1 - damping);
        samples[i] = smoothed * (1 - progress) ** 3;
      }
    }

    return buffer;
  }
}
