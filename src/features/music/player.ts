/**
 * The live player: a lookahead scheduler on the audio clock.
 *
 * A timer wakes often. Whenever the next bar line is close it asks the
 * composer for that bar, with whatever `params()` returns at that moment,
 * and hands notes to the band only as they come within the lookahead. A
 * change is therefore heard at the next bar line, and a stop leaves at most a
 * fraction of a second already committed.
 */
import {
  barSeconds,
  swungBeat,
  type Bar,
  type Composer,
  type ComposerParams,
  type NoteEvent,
} from "./composer";
import type { Band } from "./band";

const TICK_MS = 25;

/** Comfortably more than a busy main thread's worst frame. */
const LOOKAHEAD_S = 0.3;
/** A note owed from longer ago than this is skipped, not played late. */
const LATE_S = 0.05;

/** A hidden tab's timers are throttled to about a second. */
const HIDDEN_LOOKAHEAD_S = 2.5;

/** So the first bar is never scheduled into the past. */
const START_DELAY_S = 0.15;

export interface ScheduledNote {
  event: NoteEvent;
  level: number;
  time: number;
  seconds: number;
}

interface Options {
  /** The band is built on its recordings, so they are loaded before a
   *  player can exist: see `loadSamples`. */
  band: Band;
  composer: Composer;
  /** Read once per bar, as that bar is written. */
  params: () => ComposerParams;
  /** Called as each bar is written, a moment before it sounds. */
  onBar?: (bar: Bar, start: number, notes: ScheduledNote[]) => void;
}

/** A bar's notes placed on the clock. The recorder uses this too, so a file
 *  is the live music note for note. */
export function scheduleBar(bar: Bar, start: number): ScheduledNote[] {
  const secondsPerBeat = 60 / bar.bpm;

  return bar.events.map((event) => ({
    event,
    level: bar.level,
    time: start + swungBeat(event.beat, bar.swing) * secondsPerBeat,
    seconds: event.beats * secondsPerBeat,
  }));
}

export class MusicPlayer {
  private timer: number | undefined;
  private nextBarTime = 0;
  private pending: ScheduledNote[] = [];

  constructor(private readonly options: Options) {}

  start(): void {
    if (this.timer !== undefined) return;

    this.nextBarTime = this.options.band.ctx.currentTime + START_DELAY_S;
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  stop(): void {
    window.clearInterval(this.timer);
    this.timer = undefined;
    this.pending = [];
  }

  private tick(): void {
    const { band } = this.options;
    const now = band.ctx.currentTime;
    const lookahead = document.hidden ? HIDDEN_LOOKAHEAD_S : LOOKAHEAD_S;
    const horizon = now + lookahead;

    // After a stall, notes owed in the past would all sound at once. The
    // music picks up from now instead.
    if (this.nextBarTime < now) {
      this.pending = [];
      this.nextBarTime = now + START_DELAY_S;
    }

    while (this.nextBarTime < horizon) this.writeBar();

    // A shorter stall leaves this bar's earlier notes owed: they are skipped.
    const due = this.pending.filter(
      (note) => note.time < horizon && note.time >= now - LATE_S,
    );
    this.pending = this.pending.filter((note) => note.time >= horizon);

    for (const { event, level, time, seconds } of due) {
      band.play(event, level, time, seconds);
    }
  }

  private writeBar(): void {
    const { composer, params, onBar } = this.options;
    const bar = composer.nextBar(params());
    const start = this.nextBarTime;
    const notes = scheduleBar(bar, start);

    this.pending.push(...notes);
    this.nextBarTime = start + barSeconds(bar);
    onBar?.(bar, start, notes);
  }
}
