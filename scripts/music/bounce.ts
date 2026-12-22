/**
 * Records the soundtrack: `yarn music:bounce <output folder> [theme] [song]`.
 *
 * Each song is rendered by the music lab's composer and band in headless
 * Chrome, on a dev server this script starts, then brought to one loudness
 * and encoded to AAC. The game plays the files from `songs/farm` in the
 * images repo's assets. Needs Chrome (or CHROME_PATH) and ffmpeg.
 *
 * The band plays recordings of single notes, which are read from the
 * `instruments` folder beside the output folder (`songs/instruments`), or
 * from MUSIC_INSTRUMENTS if that is set. Every file the sample index names
 * must be there: a song is never recorded with an instrument short.
 *
 * `yarn music:bounce <output folder> scale [instrument]` instead writes
 * `scale_<instrument>.wav` and `.json`: each recorded instrument playing
 * every semitone it can, plainly, for checking the index's tuning.
 */
/* eslint-disable no-console */
import { spawnSync } from "node:child_process";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer, type Plugin } from "vite";

import type {
  BouncedScale,
  BouncedSong,
} from "../../src/features/music/lab/bounce";
import { SAMPLE_INDEX, playableRange } from "../../src/features/music/samples";
import { SOUNDTRACK } from "../../src/features/music/soundtrack";
import {
  THEME_NAMES,
  trackFileName,
  type ThemeName,
} from "../../src/features/music/tracks";
import { openPage, type Page } from "./chrome";

const USAGE = `Usage: yarn music:bounce <output folder> [theme] [song]
       yarn music:bounce <output folder> scale [instrument]
Themes: ${THEME_NAMES.join(", ")}. Songs count from 1.`;

/** Where the page fetches the band's recordings from this script. */
const INSTRUMENTS_ROUTE = "/music-instruments";

/** Serves the instruments folder to the page. A file that is not there is
 *  a 404, never the dev server's fallback page. */
function serveInstruments(folder: string): Plugin {
  return {
    name: "music-instruments",
    configureServer(server) {
      server.middlewares.use(INSTRUMENTS_ROUTE, (request, response) => {
        const name = path.basename(
          decodeURIComponent((request.url ?? "").split("?")[0]),
        );
        const file = path.join(folder, name);

        if (!name || !existsSync(file) || !statSync(file).isFile()) {
          response.statusCode = 404;
          response.end();
          return;
        }

        response.setHeader("Content-Type", "audio/mp4");
        createReadStream(file).pipe(response);
      });
    },
  };
}

const TARGET_LUFS = -17;

/** No peak is let past this. Slow plucked music is mostly quiet with a few
 *  tall fronts: a limiter leans on those, so every song can come up to the
 *  same loudness. The encoder can add a little on top. */
const PEAK_CEILING_DB = -2.5;
const LIMITER = [
  `limit=${(10 ** (PEAK_CEILING_DB / 20)).toFixed(3)}`,
  "attack=3",
  "release=60",
  "level=disabled",
].join(":");

const BITRATE = "80k";

interface Loudness {
  lufs: number;
  peakDb: number;
}

function ffmpeg(args: string[]): string {
  const { status, stderr, error } = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-nostats", "-y", ...args],
    { encoding: "utf8" },
  );
  if (status !== 0) throw error ?? new Error(stderr);
  return stderr;
}

function measure(file: string): Loudness {
  const report = ffmpeg([
    ...["-i", file],
    ...["-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"],
  ]);
  return {
    lufs: Number(report.match(/I:\s+(-?[\d.]+) LUFS/)?.[1]),
    peakDb: Number(report.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1]),
  };
}

function wav(samples: Buffer, sampleRate: number, channels: number): Buffer {
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2 * channels, 28);
  header.writeUInt16LE(2 * channels, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(samples.length, 40);

  return Buffer.concat([header, samples]);
}

function songsToRecord(theme?: string, song?: string) {
  const songs = THEME_NAMES.flatMap((name: ThemeName) =>
    SOUNDTRACK[name].map((seed, index) => ({
      theme: name,
      seed,
      number: index + 1,
    })),
  ).filter(
    (entry) =>
      (!theme || entry.theme === theme) &&
      (!song || entry.number === Number(song)),
  );

  if (songs.length === 0) throw new Error(USAGE);
  return songs;
}

interface Rendering {
  slices: number;
}

/** The samples of what the page last rendered. */
async function fetchSamples(
  page: Page,
  { slices }: Rendering,
): Promise<Buffer> {
  const fetched: Buffer[] = [];

  for (let i = 0; i < slices; i++) {
    const encoded = await page.evaluate<string>(
      `window.__musicBounceSlice(${i})`,
    );
    fetched.push(Buffer.from(encoded, "base64"));
  }

  return Buffer.concat(fetched);
}

/** Each pitched instrument's scale, as a file to measure. */
async function recordScales(
  page: Page,
  output: string,
  only?: string,
): Promise<void> {
  const instruments = Object.keys(SAMPLE_INDEX).filter(
    (name) => playableRange(SAMPLE_INDEX[name]) && (!only || name === only),
  );
  if (instruments.length === 0) throw new Error(USAGE);

  for (const instrument of instruments) {
    const scale = await page.evaluate<BouncedScale>(
      `window.__musicScale(${JSON.stringify(instrument)})`,
    );
    const file = path.join(output, `scale_${instrument}`);

    writeFileSync(
      `${file}.wav`,
      wav(await fetchSamples(page, scale), scale.sampleRate, scale.channels),
    );
    writeFileSync(
      `${file}.json`,
      JSON.stringify({ midis: scale.midis, stepS: scale.stepS }),
    );
    console.log(
      `${path.basename(file)}.wav  ${scale.midis.length} notes, ${scale.midis[0]} to ${scale.midis.at(-1)}, one every ${scale.stepS}s`,
    );
  }
}

async function main(): Promise<void> {
  const [folder, theme, song] = process.argv.slice(2);
  if (!folder) throw new Error(USAGE);

  const scales = theme === "scale";
  const songs = scales ? [] : songsToRecord(theme, song);
  const output = path.resolve(folder);
  const instruments = path.resolve(
    process.env.MUSIC_INSTRUMENTS ?? path.join(output, "..", "instruments"),
  );
  if (!existsSync(instruments)) {
    throw new Error(`No instruments folder at ${instruments}.`);
  }

  const scratch = mkdtempSync(path.join(tmpdir(), "music-bounce-"));
  // No watching: a file saved mid-recording would reload the page under it.
  const server = await createServer({
    server: { port: 0, host: "127.0.0.1", watch: null },
    logLevel: "error",
    plugins: [serveInstruments(instruments)],
  });

  try {
    await server.listen();
    const address = server.httpServer?.address();
    if (!address || typeof address === "string") {
      throw new Error("The dev server gave no port.");
    }

    const page = await openPage(`http://127.0.0.1:${address.port}/music`);

    try {
      await page.waitFor("window.__musicBounce");
      // Rejects, naming the files, if any recording is missing.
      const loaded = await page.evaluate<number>(
        `window.__musicLoad(${JSON.stringify(INSTRUMENTS_ROUTE)})`,
      );
      console.log(`${loaded} recordings loaded from ${instruments}`);
      mkdirSync(output, { recursive: true });

      if (scales) await recordScales(page, output, song);

      for (const { theme: name, seed, number } of songs) {
        const bounced = await page.evaluate<BouncedSong>(
          `window.__musicBounce(${JSON.stringify(name)}, ${seed})`,
        );
        // A take that reached full scale was clipped as it was written
        // down, and no gain afterwards mends that.
        if (bounced.peak >= 1) {
          throw new Error(
            `${trackFileName(name, number)} clipped: its peak is ${bounced.peak.toFixed(2)} of full scale.`,
          );
        }

        const take = path.join(scratch, "take.wav");
        const file = path.join(output, trackFileName(name, number));
        writeFileSync(
          take,
          wav(
            await fetchSamples(page, bounced),
            bounced.sampleRate,
            bounced.channels,
          ),
        );

        const { lufs, peakDb } = measure(take);
        const gain = TARGET_LUFS - lufs;
        const limited = Math.max(0, peakDb + gain - PEAK_CEILING_DB);

        ffmpeg([
          ...["-i", take],
          ...["-af", `volume=${gain.toFixed(2)}dB,alimiter=${LIMITER}`],
          // Temporal noise shaping clicks on the odd pluck.
          ...["-c:a", "aac", "-b:a", BITRATE, "-aac_tns", "0"],
          ...["-movflags", "+faststart", file],
        ]);

        const final = measure(file);
        console.log(
          [
            path.basename(file).padEnd(14),
            `${bounced.seconds.toFixed(1)}s`,
            `${bounced.bars} bars`,
            `recorded at ${lufs} LUFS`,
            `gain ${gain.toFixed(1)} dB`,
            `limited by up to ${limited.toFixed(1)} dB`,
            `now ${final.lufs} LUFS, peak ${final.peakDb} dBTP`,
            `furthest from a recording ${bounced.furthestStretch} semitones (${bounced.furthestInstrument})`,
          ].join("  "),
        );
      }
    } finally {
      await page.close();
    }
  } finally {
    await server.close();
    rmSync(scratch, { recursive: true, force: true });
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
