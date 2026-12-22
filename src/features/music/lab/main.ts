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
import { CONFIG } from "lib/config";

import { Band } from "../band";
import { MusicPlayer } from "../player";
import { SOUNDTRACK } from "../soundtrack";
import {
  PERCUSSION,
  type Instrument,
  type PercussionInstrument,
} from "../themes";
import { SONG_NAMES, THEME_NAMES, type ThemeName } from "../tracks";
import { loadBank } from "./bounce";

const THEME_NOTES: Record<ThemeName, string> = {
  spring: "Fresh and light. A guitar or a mandolin over a rolling guitar.",
  summer: "Sunny and easy, with a little swing. Harmonica and fiddle.",
  autumn: "Mellow and woody. Fiddle and guitar over a held accordion.",
  winter: "Hushed, by the fire. Piano and guitar, hardly a tap.",
  village: "Market day. Mandolin, fiddle and accordion at a bounce.",
};

const PERFORMANCES: Performance[] = [...TURN_NAMES, GAME_PERFORMANCE];

const PERFORMANCE_NOTES: Record<Performance, string> = {
  base: "The plain tune and a small band.",
  alternating: "The lead and the answer trade phrases over a slow line.",
  mayhem: "The tune as a barn dance: banjo, claps and a walking bass.",
  cycle: "Every turn in the song's own order, ending on a held chord.",
};

const VOICE_COLOURS: Record<Voice, string> = {
  lead: "#fde047",
  answer: "#86efac",
  counter: "#bbf7d0",
  guitar: "#7dd3fc",
  thumb: "#fdba74",
  piano: "#f9a8d4",
  bed: "#a78bfa",
  bass: "#fb923c",
  banjo: "#fca5a5",
  drums: "#a8a29e",
};

/** The percussion is drawn under the notes, a lane to each few players. */
const LANES = 3;
const laneOf = (instrument: Instrument): number =>
  PERCUSSION.indexOf(instrument as PercussionInstrument) % LANES;

const ROLL_SECONDS = 9;
const ROLL_PLAYHEAD = 0.3;
const ROLL_MIDI_LOW = 30;
const ROLL_MIDI_HIGH = 92;

/** Long enough for the band's fade before its context is closed. */
const CLOSE_MS = 900;

interface RollNote {
  voice: Voice;
  instrument: Instrument;
  midi: number;
  start: number;
  end: number;
}

interface Session {
  ctx: AudioContext;
  analyser: AnalyserNode;
  band: Band;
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

const query = new URLSearchParams(window.location.search);

/** `?silent` plays without reaching the speakers, for automated checks. */
const silent = query.has("silent");

/** Where the band's recordings are fetched from: the images the game is
 *  served, or `?samples=<folder url>` for a set that is not uploaded yet. */
const samplesUrl =
  query.get("samples") ?? `${CONFIG.PROTECTED_IMAGE_URL}/songs/instruments`;

const state = {
  theme: "spring" as ThemeName,
  song: SOUNDTRACK.spring[0],
  performance: GAME_PERFORMANCE,
  intensity: 1,
  volume: 0.8,
};

let session: Session | undefined;
let starting = false;

async function start(): Promise<void> {
  if (starting) return;
  starting = true;
  statusLine.textContent = "Loading the instruments...";

  // Made now, while the click still counts as the player's say-so.
  const ctx = new AudioContext();

  try {
    // Nothing plays until every recording is in: there is no other sound.
    const bank = await loadBank(samplesUrl);
    const analyser = new AnalyserNode(ctx, { fftSize: 2048 });

    play(ctx, analyser, new Band(ctx, analyser, state.volume, bank));
  } catch (error) {
    void ctx.close();
    statusLine.textContent = error instanceof Error ? error.message : "Failed";
    throw error;
  } finally {
    starting = false;
  }
}

function play(ctx: AudioContext, analyser: AnalyserNode, band: Band): void {
  if (!silent) analyser.connect(ctx.destination);

  const player = new MusicPlayer({
    band,
    composer: new Composer(),
    params: () => state,
    onBar: (bar, barStart, scheduled) => {
      session?.bars.push({ bar, start: barStart });
      session?.notes.push(
        ...scheduled.map(({ event, time, seconds }) => ({
          voice: event.voice,
          instrument: event.instrument,
          midi: event.midi,
          start: time,
          end: time + seconds,
        })),
      );
    },
  });

  session = { ctx, analyser, band, player, notes: [], bars: [] };
  playButton.textContent = "Stop";
  player.start();
}

function stop(): void {
  if (!session) return;

  const { ctx, band, player } = session;
  player.stop();
  band.release();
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
    bar.performance === "cycle" ? `cycle, now ${bar.turn}` : bar.performance,
    `section ${bar.sectionIndex + 1} (${bar.part}), bar ${bar.barInSection + 1}`,
    `${bar.bpm} bpm`,
    `${bar.carrier} has the tune`,
    bar.lift ? `up ${bar.lift}` : "home key",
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
    const lane = note.midi === 0 ? laneOf(note.instrument) : undefined;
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

playButton.addEventListener("click", () => (session ? stop() : void start()));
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
  session?.band.setVolume(state.volume);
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
