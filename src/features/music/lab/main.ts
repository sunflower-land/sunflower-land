/**
 * The music lab (dev server only): the soundtrack's generator played live,
 * with its controls exposed and a piano roll of what is being written. It
 * runs on its own, without the game.
 */
import {
  Composer,
  GAME_PERFORMANCE,
  TURN_NAMES,
  type Bar,
  type Performance,
  type Voice,
} from "../composer";
import { MusicPlayer } from "../player";
import { SOUNDTRACK } from "../soundtrack";
import { Synth } from "../synth";
import { SONG_NAMES, THEME_NAMES, type ThemeName } from "../tracks";
import "./bounce";

const THEME_NOTES: Record<ThemeName, string> = {
  spring: "Fresh and curious. Ocarina or toy piano over a clay ukulele.",
  summer: "Sunny and skipping. Marimba and toy piano over offbeat chops.",
  autumn: "Mellow and amber, mostly dorian, with a soft reed organ.",
  winter: "Hushed and snug. Toy piano and bells, hardly a beat.",
  village: "A friendly toy-band bustle, two to the bar.",
};

const PERFORMANCES: Performance[] = [...TURN_NAMES, "mayhem"];

const PERFORMANCE_NOTES: Record<Performance, string> = {
  base: "The tune played plainly.",
  alternating: "The tune passed around, bar about.",
  tumble: "Slips, and a fall at each section's end.",
  tiptoe: "A tumble, then a creep on plucks.",
  scramble: "The tune hurried in quicker notes.",
  mayhem: "All of them, base first. What the game plays.",
};

const VOICE_COLOURS: Record<Voice, string> = {
  lead: "#fde047",
  second: "#86efac",
  chords: "#7dd3fc",
  warmth: "#a78bfa",
  bass: "#fb923c",
  pot: "#f87171",
  pat: "#fca5a5",
  tick: "#f0abfc",
  shaker: "#a8a29e",
};

const PERCUSSION_LANES: Partial<Record<Voice, number>> = {
  shaker: 0,
  tick: 1,
  pat: 2,
  pot: 3,
};
const LANES = 4;

const ROLL_SECONDS = 9;
const ROLL_PLAYHEAD = 0.3;
const ROLL_MIDI_LOW = 30;
const ROLL_MIDI_HIGH = 92;

/** Long enough for the synth's fade before its context is closed. */
const CLOSE_MS = 900;

interface RollNote {
  voice: Voice;
  midi: number;
  start: number;
  end: number;
}

interface Session {
  ctx: AudioContext;
  analyser: AnalyserNode;
  synth: Synth;
  player: MusicPlayer;
  notes: RollNote[];
  bars: Array<{ bar: Bar; start: number }>;
}

const element = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;

const playButton = element<HTMLButtonElement>("play");
const themesRow = element<HTMLDivElement>("themes");
const performancesRow = element<HTMLDivElement>("performances");
const seedInput = element<HTMLInputElement>("seed");
const intensityInput = element<HTMLInputElement>("intensity");
const volumeInput = element<HTMLInputElement>("volume");
const statusLine = element<HTMLParagraphElement>("status");
const canvas = element<HTMLCanvasElement>("roll");

/** `?silent` plays without reaching the speakers, for automated checks. */
const silent = new URLSearchParams(window.location.search).has("silent");

const state = {
  theme: "spring" as ThemeName,
  song: SOUNDTRACK.spring[0],
  performance: GAME_PERFORMANCE,
  intensity: 1,
  volume: 0.8,
};

let session: Session | undefined;

function start(): void {
  const ctx = new AudioContext();
  const analyser = new AnalyserNode(ctx, { fftSize: 2048 });
  const synth = new Synth(ctx, analyser, state.volume);

  if (!silent) analyser.connect(ctx.destination);

  const player = new MusicPlayer({
    synth,
    composer: new Composer(Math.floor(Math.random() * 2 ** 32)),
    params: () => state,
    onBar: (bar, barStart, scheduled) => {
      session?.bars.push({ bar, start: barStart });
      session?.notes.push(
        ...scheduled.map(({ event, time, seconds }) => ({
          voice: event.voice,
          midi: event.midi,
          start: time,
          end: time + seconds,
        })),
      );
    },
  });

  session = { ctx, analyser, synth, player, notes: [], bars: [] };
  playButton.textContent = "Stop";
  player.start();
}

function stop(): void {
  if (!session) return;

  const { ctx, synth, player } = session;
  player.stop();
  synth.release();
  window.setTimeout(() => void ctx.close(), CLOSE_MS);
  session = undefined;
  playButton.textContent = "Play";
  statusLine.textContent = "Stopped";
}

function setSong(song: number): void {
  state.song = song >>> 0;
  seedInput.value = String(state.song);
}

function stepSong(by: number): void {
  const songs = SOUNDTRACK[state.theme];
  const playing = songs.indexOf(state.song);
  const from = playing < 0 && by < 0 ? 0 : playing;
  setSong(songs[(from + by + songs.length) % songs.length]);
}

function songLabel({ theme, song }: Bar): string {
  const index = SOUNDTRACK[theme].indexOf(song);
  return index < 0
    ? `${theme}, song ${song}`
    : `${theme} ${index + 1}/${SOUNDTRACK[theme].length} "${SONG_NAMES[theme][index]}"`;
}

function describe(bar: Bar): string {
  return [
    songLabel(bar),
    bar.performance === "mayhem" ? `mayhem, now ${bar.turn}` : bar.performance,
    `section ${bar.sectionIndex + 1} (${bar.part}), bar ${bar.barInSection + 1}`,
    `${bar.bpm} bpm`,
    bar.chordName,
    `energy ${bar.energy.toFixed(2)}`,
    [...new Set(bar.events.map(({ voice }) => voice))].join(" + ") || "silence",
  ].join("  |  ");
}

function draw(): void {
  requestAnimationFrame(draw);

  const ratio = window.devicePixelRatio || 1;
  const width = Math.floor(canvas.clientWidth * ratio);
  const height = Math.floor(canvas.clientHeight * ratio);

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const context = canvas.getContext("2d");
  if (!context) return;

  context.globalAlpha = 1;
  context.fillStyle = "#0c0a09";
  context.fillRect(0, 0, width, height);

  if (!session) return;

  const now = session.ctx.currentTime;
  const pixelsPerSecond = width / ROLL_SECONDS;
  const playheadX = width * ROLL_PLAYHEAD;
  const xAt = (time: number) => playheadX + (time - now) * pixelsPerSecond;
  const pitchHeight = height * 0.84;
  const rowHeight = pitchHeight / (ROLL_MIDI_HIGH - ROLL_MIDI_LOW);
  const laneHeight = (height - pitchHeight) / LANES;

  session.notes = session.notes.filter((note) => xAt(note.end) > 0);
  session.bars = session.bars.filter((_, i, bars) => {
    const next = bars[i + 1];
    return !next || xAt(next.start) > 0;
  });

  context.fillStyle = "#292524";
  for (const bar of session.bars) {
    context.fillRect(Math.round(xAt(bar.start)), 0, ratio, height);
  }

  for (const note of session.notes) {
    const x = xAt(note.start);
    const lane = PERCUSSION_LANES[note.voice];
    const sounding = note.start <= now && note.end >= now;

    context.globalAlpha = sounding ? 1 : note.end < now ? 0.3 : 0.7;
    context.fillStyle = VOICE_COLOURS[note.voice];

    if (lane === undefined) {
      const y = pitchHeight - (note.midi - ROLL_MIDI_LOW + 1) * rowHeight;
      const length = (note.end - note.start) * pixelsPerSecond - ratio;
      context.fillRect(x, y, Math.max(2, length), rowHeight);
    } else {
      const y = pitchHeight + lane * laneHeight + ratio;
      context.fillRect(x, y, 4 * ratio, laneHeight - 2 * ratio);
    }
  }

  context.globalAlpha = 1;
  context.fillStyle = "#fafaf9";
  context.fillRect(playheadX, 0, ratio, height);

  const current = session.bars.filter((bar) => bar.start <= now).at(-1);
  if (current) statusLine.textContent = describe(current.bar);
}

function renderThemes(): void {
  themesRow.replaceChildren(
    ...THEME_NAMES.map((theme) => {
      const button = document.createElement("button");
      const name = document.createElement("strong");

      name.textContent = theme;
      button.append(name, THEME_NOTES[theme]);
      button.dataset.theme = theme;
      button.setAttribute("aria-pressed", String(theme === state.theme));
      button.addEventListener("click", () => {
        state.theme = theme;
        setSong(SOUNDTRACK[theme][0]);
        renderThemes();
      });

      return button;
    }),
  );
}

function renderPerformances(): void {
  performancesRow.replaceChildren(
    ...PERFORMANCES.map((performance) => {
      const button = document.createElement("button");
      const name = document.createElement("strong");

      name.textContent =
        performance === GAME_PERFORMANCE
          ? `${performance} (in game)`
          : performance;
      button.append(name, PERFORMANCE_NOTES[performance]);
      button.setAttribute(
        "aria-pressed",
        String(performance === state.performance),
      );
      button.addEventListener("click", () => {
        state.performance = performance;
        renderPerformances();
      });

      return button;
    }),
  );
}

playButton.addEventListener("click", () => (session ? stop() : start()));
element("previous").addEventListener("click", () => stepSong(-1));
element("next").addEventListener("click", () => stepSong(1));
element("random").addEventListener("click", () =>
  setSong(Math.floor(Math.random() * 1_000_000)),
);
seedInput.addEventListener("change", () => setSong(Number(seedInput.value)));

intensityInput.value = String(state.intensity);
intensityInput.addEventListener("input", () => {
  state.intensity = Number(intensityInput.value);
});

volumeInput.value = String(state.volume);
volumeInput.addEventListener("input", () => {
  state.volume = Number(volumeInput.value);
  session?.synth.setVolume(state.volume);
});

element("legend").replaceChildren(
  ...(Object.keys(VOICE_COLOURS) as Voice[]).map((voice) => {
    const chip = document.createElement("span");
    chip.textContent = voice;
    chip.style.setProperty("--chip", VOICE_COLOURS[voice]);
    return chip;
  }),
);

setSong(state.song);
renderThemes();
renderPerformances();
draw();

declare global {
  interface Window {
    /** What the output is doing right now, for automated checks. */
    __musicLab?: () => { playing: boolean; seconds: number; peak: number };
  }
}

window.__musicLab = () => {
  if (!session) return { playing: false, seconds: 0, peak: 0 };

  const samples = new Float32Array(session.analyser.fftSize);
  session.analyser.getFloatTimeDomainData(samples);

  return {
    playing: true,
    seconds: session.ctx.currentTime,
    peak: samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0),
  };
};
