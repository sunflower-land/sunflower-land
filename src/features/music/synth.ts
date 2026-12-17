/**
 * The soundtrack's band, built from raw signals as they are played: no
 * samples, no files. A small handmade band - felted toy piano, clay ocarina,
 * a ukulele with a clay body, kalimba, soft marimba, mellow bells, a round
 * rubbery bass, a toy reed organ, and percussion tapped on clay pots, paper
 * and cork.
 *
 * Nothing here is exact: each note is a few cents off and a moment late or
 * early, as it would be from small hands. A synth is handed its context and
 * the node it leaves through, so the lab plays it live and the recorder runs
 * the same code offline.
 */
import type { NoteEvent, Voice } from "./composer";
import { renderPluckedString, type StringSpec } from "./pluckedString";
import type { Instrument } from "./themes";

type Resonance = [hz: number, gainDb: number, q: number];

interface Placement {
  /** How much of the instrument is heard in the room. */
  room: number;
  /** The resonances of the body it sounds through. */
  body: Resonance[];
  /** Where its top end rolls away, in hertz. */
  top: number;
  peak: number;
}

interface Plucked extends Placement {
  kind: "plucked";
  string: Omit<StringSpec, "decaySeconds">;
  /** Seconds for a note at middle C to ring down; lower ones ring longer. */
  decayS: number;
  releaseS: number;
}

/** Each partial is a ratio to the note, its share, and the seconds it takes
 *  to die away by two thirds at middle C. */
type Partial = [ratio: number, share: number, dieS: number];

interface Struck extends Placement {
  kind: "struck";
  partials: Partial[];
  /** The soft knock of the hammer, mallet or thumb, as a share of the note,
   *  and where it sits. */
  knock: number;
  knockHz: number;
  /** Whether a note is stopped when it ends, or left to ring. */
  damped: boolean;
  /** Cents the note starts above itself and how fast it settles. */
  bendCents: number;
  bendS: number;
}

interface Blown extends Placement {
  kind: "blown";
  partials: Array<[ratio: number, share: number]>;
  breath: number;
  /** Cents a held note is scooped up into from below. */
  scoopCents: number;
  vibratoCents: number;
  vibratoHz: number;
}

interface Other extends Placement {
  kind:
    | "harmonium"
    | "claypot"
    | "potTap"
    | "thumbPat"
    | "woodTick"
    | "paperShaker";
}

type Spec = Plucked | Struck | Blown | Other;

const INSTRUMENTS: Record<Instrument, Spec> = {
  // Rods struck by a felt hammer: a fundamental with a twin a few cents
  // off it, which gives the gentle beat of a toy, and a high partial that
  // is gone almost at once.
  toyPiano: {
    kind: "struck",
    partials: [
      [1, 1, 0.5],
      [1.004, 0.32, 0.38],
      [2.01, 0.4, 0.2],
      [4.16, 0.09, 0.05],
    ],
    knock: 0.32,
    knockHz: 380,
    damped: false,
    bendCents: 0,
    bendS: 0,
    top: 3600,
    peak: 0.27,
    room: 0.3,
    body: [[700, 2, 1.2]],
  },
  // Breath through a clay vessel: nearly a sine, a little air in it, each
  // held note scooped into and given a slow vibrato.
  ocarina: {
    kind: "blown",
    partials: [
      [1, 1],
      [2, 0.1],
      [3, 0.05],
    ],
    breath: 0.05,
    scoopCents: 35,
    vibratoCents: 9,
    vibratoHz: 4.8,
    top: 3000,
    peak: 0.26,
    room: 0.32,
    body: [],
  },
  // A short, soft pluck through a small clay body.
  clayUke: {
    kind: "plucked",
    string: { damping: 0.55, pluckBrightness: 0.08, pluckPosition: 0.3 },
    decayS: 0.9,
    releaseS: 0.06,
    top: 2800,
    peak: 0.5,
    room: 0.2,
    body: [
      [250, 3, 1.4],
      [560, 2, 1.6],
    ],
  },
  kalimba: {
    kind: "struck",
    partials: [
      [1, 1, 0.36],
      [2.01, 0.08, 0.14],
      [5.6, 0.1, 0.035],
    ],
    knock: 0.25,
    knockHz: 600,
    damped: false,
    bendCents: 0,
    bendS: 0,
    top: 3400,
    peak: 0.28,
    room: 0.32,
    body: [[320, 2, 1]],
  },
  marimba: {
    kind: "struck",
    partials: [
      [1, 1, 0.22],
      [3.98, 0.12, 0.05],
      [9.4, 0.02, 0.012],
    ],
    knock: 0.18,
    knockHz: 700,
    damped: false,
    bendCents: 0,
    bendS: 0,
    top: 3600,
    peak: 0.3,
    room: 0.26,
    body: [],
  },
  bells: {
    kind: "struck",
    partials: [
      [1, 1, 0.55],
      [2.76, 0.16, 0.14],
      [5.4, 0.025, 0.04],
    ],
    knock: 0.05,
    knockHz: 1600,
    damped: false,
    bendCents: 0,
    bendS: 0,
    top: 3800,
    peak: 0.2,
    room: 0.42,
    body: [],
  },
  // Round and a little squashy: it lands a shade sharp and settles, like a
  // thick rubber band, and stops when the note does.
  rubberBass: {
    kind: "struck",
    partials: [
      [1, 1, 0.5],
      [2, 0.42, 0.3],
      [3, 0.14, 0.16],
    ],
    knock: 0.12,
    knockHz: 260,
    damped: true,
    bendCents: 22,
    bendS: 0.03,
    top: 1400,
    peak: 0.16,
    room: 0.05,
    body: [],
  },
  harmonium: {
    kind: "harmonium",
    top: 1300,
    peak: 0.035,
    room: 0.35,
    body: [],
  },
  claypot: { kind: "claypot", top: 3000, peak: 0.34, room: 0.12, body: [] },
  potTap: { kind: "potTap", top: 3200, peak: 0.16, room: 0.14, body: [] },
  thumbPat: { kind: "thumbPat", top: 1500, peak: 0.24, room: 0.08, body: [] },
  woodTick: { kind: "woodTick", top: 3500, peak: 0.09, room: 0.12, body: [] },
  paperShaker: {
    kind: "paperShaker",
    top: 3800,
    peak: 0.08,
    room: 0.1,
    body: [],
  },
};

/** Where each part sits in the mix. */
const VOICE_LEVEL: Record<Voice, number> = {
  lead: 1,
  second: 0.5,
  chords: 0.38,
  warmth: 1,
  bass: 1,
  pot: 1,
  pat: 1,
  tick: 1,
  shaker: 1,
};

/** How late a note may land, how unevenly it is touched and how far out of
 *  tune: small hands, not a sequencer. The percussion keeps tighter time. */
const LOOSENESS_S = 0.012;
const PERCUSSION_LOOSENESS_S = 0.005;
const TOUCH_SPREAD = 0.2;
const DETUNE_CENTS = 5;

/** The time a strumming hand takes from one string to the next. */
const STRUM_S = 0.014;

/** How long a finger takes to leave a string. */
const PLUCK_S = 0.003;

/** Rendered string notes kept. A song stays in one key, so few recur. */
const STRING_NOTES_KEPT = 120;
const PLUCKS_PER_NOTE = 2;

const MIDDLE_C = 60;
const ROOM_SECONDS = 1.3;
const NOISE_SECONDS = 2;

/** Below this nothing is wanted: it is rumble on a big speaker and nothing
 *  on a small one. */
const LOW_CUT_HZ = 60;

const RELEASE_TAU_S = 0.07;
const UNPLUG_MS = 800;

const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Low notes ring longer than high ones. */
const ringScale = (midi: number) => 2 ** ((MIDDLE_C - midi) / 24);

export class Synth {
  private readonly master: GainNode;
  private readonly bus: AudioNode;
  private readonly room: ConvolverNode;
  private readonly noise: AudioBuffer;
  private readonly inputs = new Map<Instrument, AudioNode>();
  private readonly stringNotes = new Map<string, AudioBuffer>();

  constructor(
    readonly ctx: BaseAudioContext,
    destination: AudioNode,
    volume: number,
    private readonly random: () => number = Math.random,
  ) {
    const lowCut = new BiquadFilterNode(ctx, {
      type: "highpass",
      frequency: LOW_CUT_HZ,
      Q: 0.6,
    });
    const glue = new DynamicsCompressorNode(ctx, {
      threshold: -18,
      knee: 12,
      ratio: 2.5,
      attack: 0.012,
      release: 0.22,
    });
    // Catches the front of a struck note, which stands far above its ring.
    const catcher = new DynamicsCompressorNode(ctx, {
      threshold: -11,
      knee: 6,
      ratio: 10,
      attack: 0.002,
      release: 0.08,
    });
    this.master = new GainNode(ctx, { gain: volume });
    lowCut.connect(glue).connect(catcher).connect(this.master);
    this.master.connect(destination);
    this.bus = lowCut;

    this.room = new ConvolverNode(ctx, { buffer: this.createRoom() });
    this.room.connect(this.bus);
    this.noise = this.createNoise();
  }

  setVolume(volume: number): void {
    this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.03);
  }

  /** `level` is the theme's own trim. */
  play(event: NoteEvent, level: number, time: number, seconds: number): void {
    const instrument = INSTRUMENTS[event.instrument];
    const touch = 1 - TOUCH_SPREAD / 2 + TOUCH_SPREAD * this.random();
    const peak =
      instrument.peak *
      VOICE_LEVEL[event.voice] *
      event.velocity *
      level *
      touch;
    const loose = event.midi > 0 ? LOOSENESS_S : PERCUSSION_LOOSENESS_S;
    // A strum is one hand, so its strings share the timing of the first.
    const start =
      time +
      (event.strum > 0
        ? LOOSENESS_S / 2 + event.strum * STRUM_S
        : this.random() * loose);
    const detune = (this.random() - 0.5) * 2 * DETUNE_CENTS;
    const output = this.inputFor(event.instrument);

    switch (instrument.kind) {
      case "plucked":
        return this.pluck(instrument, event, peak, start, seconds, output);
      case "struck":
        return this.strike(
          instrument,
          event,
          peak,
          start,
          seconds,
          detune,
          output,
        );
      case "blown":
        return this.blow(
          instrument,
          event.midi,
          peak,
          start,
          seconds,
          detune,
          output,
        );
      case "harmonium":
        return this.swell(event.midi, peak, time, seconds, output);
      case "claypot":
        return this.claypot(peak, start, output);
      case "potTap":
        return this.potTap(peak, start, output);
      case "thumbPat":
        return this.thumbPat(peak, start, output);
      case "woodTick":
        return this.woodTick(peak, start, output);
      case "paperShaker":
        return this.paperShaker(peak, start, output);
    }
  }

  /** Fade out and unplug. Notes already scheduled run on into the closed
   *  gain, so nothing is cut while it sounds. */
  release(): void {
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, RELEASE_TAU_S);
    setTimeout(() => this.master.disconnect(), UNPLUG_MS);
  }

  /** The body of an instrument, its top end, and its place in the room. */
  private inputFor(name: Instrument): AudioNode {
    const existing = this.inputs.get(name);
    if (existing) return existing;

    const { ctx } = this;
    const { body, room, top } = INSTRUMENTS[name];
    const input = new GainNode(ctx);
    const voiced = body.reduce<AudioNode>(
      (node, [frequency, gain, Q]) =>
        node.connect(
          new BiquadFilterNode(ctx, { type: "peaking", frequency, gain, Q }),
        ),
      input,
    );
    const softened = voiced.connect(
      new BiquadFilterNode(ctx, { type: "lowpass", frequency: top, Q: 0.5 }),
    );

    softened.connect(this.bus);
    softened.connect(new GainNode(ctx, { gain: room })).connect(this.room);
    this.inputs.set(name, input);
    return input;
  }

  private pluck(
    instrument: Plucked,
    event: NoteEvent,
    peak: number,
    time: number,
    seconds: number,
    output: AudioNode,
  ): void {
    const { ctx } = this;
    const end = time + seconds;
    const buffer = this.stringNote(event.instrument, instrument, event.midi);
    // A soft touch is a duller one.
    const tone = new BiquadFilterNode(ctx, {
      type: "lowpass",
      frequency: instrument.top * (0.45 + 0.55 * event.velocity),
      Q: 0.5,
    });
    const amp = new GainNode(ctx, { gain: 0 });

    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(peak, time + PLUCK_S);
    amp.gain.setTargetAtTime(0, end, instrument.releaseS);
    tone.connect(amp).connect(output);

    const string = new AudioBufferSourceNode(ctx, {
      buffer,
      detune: (this.random() - 0.5) * 2 * DETUNE_CENTS,
    });
    string.connect(tone);
    string.start(time);
    string.stop(end + instrument.releaseS * 8);
  }

  /** A rod, a bar or a tine: its partials sound together and die in turn. */
  private strike(
    instrument: Struck,
    event: NoteEvent,
    peak: number,
    time: number,
    seconds: number,
    detune: number,
    output: AudioNode,
  ): void {
    const { ctx } = this;
    const hz = midiToHz(event.midi) * 2 ** (detune / 1200);
    const end = time + seconds;
    // A soft touch is a duller one: the upper partials are struck less.
    const brightness = 0.5 + 0.5 * event.velocity;

    instrument.partials.forEach(([ratio, share, dieS], i) => {
      const dies = dieS * ringScale(event.midi);
      const partial = new OscillatorNode(ctx, { frequency: hz * ratio });
      const amp = new GainNode(ctx, { gain: 0 });
      const level = peak * share * (i === 0 ? 1 : brightness);

      if (instrument.bendCents > 0) {
        partial.detune.setValueAtTime(instrument.bendCents, time);
        partial.detune.setTargetAtTime(0, time, instrument.bendS);
      }

      amp.gain.setValueAtTime(0, time);
      amp.gain.linearRampToValueAtTime(level, time + 0.003);
      amp.gain.setTargetAtTime(0, time + 0.003, dies);

      const stop = instrument.damped
        ? Math.min(end, time + dies * 8)
        : time + dies * 8;
      if (instrument.damped) amp.gain.setTargetAtTime(0, end, 0.04);

      partial.connect(amp).connect(output);
      partial.start(time);
      partial.stop(stop + (instrument.damped ? 0.3 : 0));
    });

    this.burst(time, 0.05, {
      type: "bandpass",
      hz: instrument.knockHz,
      q: 1,
      peak: peak * instrument.knock,
      riseS: 0.001,
      fallS: 0.009,
      output,
    });
  }

  /** Breath through clay: scooped into, held with a slow vibrato, let go. */
  private blow(
    instrument: Blown,
    midi: number,
    peak: number,
    time: number,
    seconds: number,
    detune: number,
    output: AudioNode,
  ): void {
    const { ctx } = this;
    const hz = midiToHz(midi);
    const held = Math.max(0.08, seconds - Math.min(0.06, seconds * 0.15));
    const end = time + held;
    const amp = new GainNode(ctx, { gain: 0 });
    const scoop = seconds >= 0.4 ? instrument.scoopCents : 8;

    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(peak * 0.8, time + 0.035);
    amp.gain.setTargetAtTime(peak, time + 0.035, 0.12);
    amp.gain.setTargetAtTime(0, end, 0.045);
    amp.connect(output);

    // Vibrato comes in once the note has settled.
    const vibrato = new OscillatorNode(ctx, {
      frequency: instrument.vibratoHz * (0.92 + this.random() * 0.16),
    });
    const depth = new GainNode(ctx, { gain: 0 });
    depth.gain.setValueAtTime(0, time);
    depth.gain.setValueAtTime(0, time + 0.25);
    depth.gain.linearRampToValueAtTime(instrument.vibratoCents, time + 0.6);
    vibrato.connect(depth);
    vibrato.start(time);
    vibrato.stop(end + 0.4);

    for (const [ratio, share] of instrument.partials) {
      const wave = new OscillatorNode(ctx, { frequency: hz * ratio });
      const level = new GainNode(ctx, { gain: share });

      wave.detune.setValueAtTime(detune - scoop, time);
      wave.detune.setTargetAtTime(detune, time, 0.03);
      depth.connect(wave.detune);
      wave.connect(level).connect(amp);
      wave.start(time);
      wave.stop(end + 0.4);
    }

    // The air in the tone, and a soft puff as it starts.
    this.burst(time, Math.min(NOISE_SECONDS / 2, held + 0.2), {
      type: "bandpass",
      hz: hz * 2,
      q: 4,
      peak: peak * instrument.breath,
      riseS: 0.03,
      fallS: Math.min(held, 0.15),
      output,
    });
    this.burst(time, 0.08, {
      type: "bandpass",
      hz: 1400,
      q: 0.8,
      peak: peak * 0.12,
      riseS: 0.006,
      fallS: 0.02,
      output,
    });
  }

  /** A toy reed organ: a quiet chord that rises, falls and is gone within
   *  its own length. */
  private swell(
    midi: number,
    peak: number,
    time: number,
    seconds: number,
    output: AudioNode,
  ): void {
    const { ctx } = this;
    const top = time + seconds * 0.4;
    const amp = new GainNode(ctx, { gain: 0 });

    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(peak, top);
    amp.gain.setTargetAtTime(0, top, seconds * 0.18);

    for (const detune of [-6, 5]) {
      const wave = new OscillatorNode(ctx, {
        type: "triangle",
        frequency: midiToHz(midi),
        detune,
      });
      wave.connect(amp);
      wave.start(time);
      wave.stop(time + seconds * 1.6);
    }

    amp.connect(output);
  }

  /** A hand cupped over the mouth of a clay pot: a round "doop" that drops
   *  as it dies. */
  private claypot(peak: number, time: number, output: AudioNode): void {
    this.drop(
      time,
      { fromHz: 220, toHz: 130, dropS: 0.06, dieS: 0.09, peak },
      output,
    );
    this.burst(time, 0.04, {
      type: "lowpass",
      hz: 1200,
      q: 0.7,
      peak: peak * 0.22,
      riseS: 0.001,
      fallS: 0.008,
      output,
    });
  }

  /** A finger on the pot's shoulder: a little clay "tock". */
  private potTap(peak: number, time: number, output: AudioNode): void {
    this.drop(
      time,
      { fromHz: 560, toHz: 470, dropS: 0.03, dieS: 0.035, peak },
      output,
    );
    this.burst(time, 0.03, {
      type: "bandpass",
      hz: 1300,
      q: 1.5,
      peak: peak * 0.5,
      riseS: 0.001,
      fallS: 0.006,
      output,
    });
  }

  /** A thumb patted on a soft lump of clay. */
  private thumbPat(peak: number, time: number, output: AudioNode): void {
    this.drop(
      time,
      { fromHz: 150, toHz: 110, dropS: 0.04, dieS: 0.045, peak },
      output,
    );
    this.burst(time, 0.06, {
      type: "lowpass",
      hz: 600,
      q: 0.7,
      peak: peak * 0.5,
      riseS: 0.002,
      fallS: 0.018,
      output,
    });
  }

  /** A cork tapped on a wooden block. */
  private woodTick(peak: number, time: number, output: AudioNode): void {
    this.drop(
      time,
      { fromHz: 1180, toHz: 1100, dropS: 0.01, dieS: 0.02, peak },
      output,
    );
    this.burst(time, 0.03, {
      type: "bandpass",
      hz: 2000,
      q: 1.2,
      peak: peak * 0.35,
      riseS: 0.001,
      fallS: 0.005,
      output,
    });
  }

  /** Seeds in a folded paper tube: the sound swells into its peak. */
  private paperShaker(peak: number, time: number, output: AudioNode): void {
    this.burst(time, 0.2, {
      type: "bandpass",
      hz: 2600,
      q: 0.8,
      peak,
      riseS: 0.014,
      fallS: 0.03,
      output,
    });
    this.burst(time, 0.12, {
      type: "bandpass",
      hz: 1500,
      q: 1,
      peak: peak * 0.4,
      riseS: 0.01,
      fallS: 0.02,
      output,
    });
  }

  /** A sine that falls in pitch as it dies: the body of a hand drum. */
  private drop(
    time: number,
    shape: {
      fromHz: number;
      toHz: number;
      dropS: number;
      dieS: number;
      peak: number;
    },
    output: AudioNode,
  ): void {
    const { ctx } = this;
    const wave = new OscillatorNode(ctx, { frequency: shape.fromHz });
    const amp = new GainNode(ctx, { gain: 0 });

    wave.frequency.setValueAtTime(shape.fromHz, time);
    wave.frequency.exponentialRampToValueAtTime(shape.toHz, time + shape.dropS);
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(shape.peak, time + 0.003);
    amp.gain.setTargetAtTime(0, time + 0.003, shape.dieS);
    wave.connect(amp).connect(output);
    wave.start(time);
    wave.stop(time + shape.dieS * 8);
  }

  /** A slice of the shared noise, from a random place so no two match. */
  private burst(
    time: number,
    seconds: number,
    shape: {
      type: BiquadFilterType;
      hz: number;
      q: number;
      peak: number;
      riseS: number;
      fallS: number;
      output: AudioNode;
    },
  ): void {
    const { ctx } = this;
    const source = new AudioBufferSourceNode(ctx, { buffer: this.noise });
    const filter = new BiquadFilterNode(ctx, {
      type: shape.type,
      frequency: shape.hz,
      Q: shape.q,
    });
    const amp = new GainNode(ctx, { gain: 0 });

    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(shape.peak, time + shape.riseS);
    amp.gain.setTargetAtTime(0, time + shape.riseS, shape.fallS);
    source.connect(filter).connect(amp).connect(shape.output);
    source.start(time, this.random() * (NOISE_SECONDS - seconds), seconds);
  }

  /** A string is rendered the first time it is asked for and kept: the model
   *  is too tight a loop for the audio graph to run live. */
  private stringNote(
    name: Instrument,
    { string, decayS }: Plucked,
    midi: number,
  ): AudioBuffer {
    const take = Math.floor(this.random() * PLUCKS_PER_NOTE);
    const key = `${name}:${midi}:${take}`;
    const kept = this.stringNotes.get(key);

    if (kept) {
      // Moved to the back of the queue: the longest unused goes first.
      this.stringNotes.delete(key);
      this.stringNotes.set(key, kept);
      return kept;
    }

    const { ctx } = this;
    const samples = renderPluckedString(
      ctx.sampleRate,
      midiToHz(midi),
      { ...string, decaySeconds: decayS * ringScale(midi) },
      this.random,
    );
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    this.stringNotes.set(key, buffer);

    if (this.stringNotes.size > STRING_NOTES_KEPT) {
      const [oldest] = this.stringNotes.keys();
      this.stringNotes.delete(oldest);
    }

    return buffer;
  }

  private createNoise(): AudioBuffer {
    const { ctx } = this;
    const length = ctx.sampleRate * NOISE_SECONDS;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = this.random() * 2 - 1;
    return buffer;
  }

  /** A small room with soft walls: noise that darkens as it dies away. */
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
