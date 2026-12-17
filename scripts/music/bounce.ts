/**
 * Records the soundtrack: `yarn music:bounce <output folder> [theme] [song]`.
 *
 * Each song is rendered by the music lab's composer and synth in headless
 * Chrome, on a dev server this script starts, then brought to one loudness
 * and encoded to AAC. The game plays the files from `songs/farm` in the
 * images repo's assets. Needs Chrome (or CHROME_PATH) and ffmpeg.
 */
/* eslint-disable no-console */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "vite";

import type { BouncedSong } from "../../src/features/music/lab/bounce";
import { SOUNDTRACK } from "../../src/features/music/soundtrack";
import {
  THEME_NAMES,
  trackFileName,
  type ThemeName,
} from "../../src/features/music/tracks";
import { openPage } from "./chrome";

const USAGE = `Usage: yarn music:bounce <output folder> [theme] [song]
Themes: ${THEME_NAMES.join(", ")}. Songs count from 1.`;

const TARGET_LUFS = -17;

/** The gain is held back for a song whose peaks would pass this. The encoder
 *  can add a little on top. */
const PEAK_CEILING_DBTP = -3;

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

function wav(samples: Buffer, sampleRate: number): Buffer {
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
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

async function main(): Promise<void> {
  const [folder, theme, song] = process.argv.slice(2);
  if (!folder) throw new Error(USAGE);

  const songs = songsToRecord(theme, song);
  const output = path.resolve(folder);
  const scratch = mkdtempSync(path.join(tmpdir(), "music-bounce-"));
  // No watching: a file saved mid-recording would reload the page under it.
  const server = await createServer({
    server: { port: 0, host: "127.0.0.1", watch: null },
    logLevel: "error",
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
      mkdirSync(output, { recursive: true });

      for (const { theme: name, seed, number } of songs) {
        const bounced = await page.evaluate<BouncedSong>(
          `window.__musicBounce(${JSON.stringify(name)}, ${seed})`,
        );
        const slices: Buffer[] = [];

        for (let i = 0; i < bounced.slices; i++) {
          const encoded = await page.evaluate<string>(
            `window.__musicBounceSlice(${i})`,
          );
          slices.push(Buffer.from(encoded, "base64"));
        }

        const take = path.join(scratch, "take.wav");
        const file = path.join(output, trackFileName(name, number));
        writeFileSync(take, wav(Buffer.concat(slices), bounced.sampleRate));

        const { lufs, peakDb } = measure(take);
        const gain = Math.min(TARGET_LUFS - lufs, PEAK_CEILING_DBTP - peakDb);

        ffmpeg([
          ...["-i", take, "-af", `volume=${gain.toFixed(2)}dB`],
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
            `now ${final.lufs} LUFS, peak ${final.peakDb} dBTP`,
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
