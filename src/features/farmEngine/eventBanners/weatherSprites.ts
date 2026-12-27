import type Phaser from "phaser";
import { bakeCanvas } from "./pixelSprites";

/** Full-screen weather art, drawn in code at the farm's pixel size. EDG32. */

const FUNNEL = { width: 104, height: 150 };
const FUNNEL_FRAMES = 8;
const FUNNEL_TONES = ["#ffffff", "#c0cbdc", "#8b9bb4", "#5a6988"];

/** A tornado's funnel turning: bands of dust winding down to its foot. */
export function bakeFunnel(scene: Phaser.Scene): string[] {
  const { width, height } = FUNNEL;
  return Array.from({ length: FUNNEL_FRAMES }, (_, frame) =>
    bakeCanvas(scene, `event-funnel|${frame}`, width, height, (context) => {
      const turn = frame / FUNNEL_FRAMES;
      for (let y = 0; y < height; y++) {
        const up = 1 - y / height;
        const half = Math.round(3 + up ** 1.6 * 42);
        // The whole column snakes as it turns.
        const sway = Math.sin(y / 18 + turn * Math.PI * 2) * 4 * (1 - up / 2);
        const left = Math.round(width / 2 + sway) - half;
        for (let x = -1; x <= half * 2; x++) {
          const across = x / (half * 2);
          // Bands slope down across it, and scroll round with the turn.
          const band = y / 9 + across * 1.4 - turn * 2;
          const tone = Math.floor((band - Math.floor(band)) * 3);
          const isEdge = x === -1 || x === half * 2;
          context.fillStyle = isEdge
            ? "#3a4466"
            : FUNNEL_TONES[Math.min(3, tone + (across > 0.72 ? 1 : 0))];
          context.fillRect(left + x, y, 1, 1);
        }
      }
    }),
  );
}

/** How far a wave repeats. */
export const WAVE_LENGTH = 32;

/** One length of a water surface: foam on the crest, sea below it. */
export const bakeWave = (
  scene: Phaser.Scene,
  depth: number,
  { foam, body }: { foam: string; body: string },
) =>
  bakeCanvas(
    scene,
    `event-wave|${depth}|${body}`,
    WAVE_LENGTH,
    depth,
    (context) => {
      for (let x = 0; x < WAVE_LENGTH; x++) {
        const crest = Math.round(
          3 + Math.sin((x / WAVE_LENGTH) * Math.PI * 2) * 2.5,
        );
        context.fillStyle = body;
        context.fillRect(x, crest, 1, depth - crest);
        context.fillStyle = foam;
        context.fillRect(x, crest, 1, 2);
      }
      // Glints, sparser further down.
      for (let y = 12; y < depth; y += 11) {
        const x = (y * 7) % (WAVE_LENGTH - 8);
        context.fillRect(x, y, 6, 1);
        context.fillRect(x + 2, y + 1, 3, 1);
      }
    },
  );

const FROST_STAGES = 6;
/** Art px in from each edge the frost ends up reaching, at most. */
const FROST_REACH = 46;

/** Cheap, repeatable noise: the same crystal grows through every stage. */
const noise = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Frost creeping in from the screen's edges, stage by stage. */
export function bakeFrost(
  scene: Phaser.Scene,
  width: number,
  height: number,
): string[] {
  const reach = Math.min(FROST_REACH, width * 0.22);
  return Array.from({ length: FROST_STAGES }, (_, stage) =>
    bakeCanvas(
      scene,
      `event-frost|${width}x${height}|${stage}`,
      width,
      height,
      (context) => {
        const grown = (reach * (stage + 1)) / FROST_STAGES;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
            if (edge > grown) continue;
            // Needles: some rows and columns reach much further than others.
            const needle = noise(
              Math.floor((x + y) / 3),
              Math.floor((x - y) / 3),
            );
            const depth = edge / (grown * (0.35 + needle * 0.65));
            if (depth > 1) continue;
            context.fillStyle =
              depth < 0.35 ? "#ffffff" : depth < 0.75 ? "#c0f4ff" : "#8fd3ff";
            context.fillRect(x, y, 1, 1);
          }
        }
      },
    ),
  );
}

const MOON_RADIUS = 25;
const CRATERS = [
  [-9, -7, 5],
  [7, -11, 3],
  [9, 5, 6],
  [-6, 10, 4],
  [-15, 3, 2],
  [1, 0, 2],
];

/** A big full moon, lit from the top left like the rest of the game. */
export const bakeMoon = (scene: Phaser.Scene) => {
  const size = MOON_RADIUS * 2 + 2;
  return bakeCanvas(scene, "event-moon", size, size, (context) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x + 0.5 - size / 2;
        const dy = y + 0.5 - size / 2;
        const distance = Math.hypot(dx, dy);
        if (distance > MOON_RADIUS + 1) continue;
        const shade = Math.hypot(dx + 5, dy + 5) > MOON_RADIUS;
        const inCrater = CRATERS.some(
          ([cx, cy, r]) => Math.hypot(dx - cx, dy - cy) < r,
        );
        context.fillStyle =
          distance > MOON_RADIUS
            ? "#181425"
            : inCrater
              ? shade
                ? "#8b9bb4"
                : "#c0cbdc"
              : shade
                ? "#c0cbdc"
                : "#ffffff";
        context.fillRect(x, y, 1, 1);
      }
    }
  });
};

/** A fork of lightning, different every time. */
export const bakeBolt = (scene: Phaser.Scene, index: number, height: number) =>
  bakeCanvas(scene, `event-bolt|${index}|${height}`, 48, height, (context) => {
    const fork = (fromX: number, fromY: number, toY: number, lean: number) => {
      let x = fromX;
      for (let y = fromY; y < toY; y++) {
        if (y % 7 === 0) x += (Math.random() - 0.5) * 14 + lean;
        x = Math.max(3, Math.min(44, x));
        context.fillStyle = "#fee761";
        context.fillRect(Math.round(x) - 1, y, 4, 1);
        context.fillStyle = "#ffffff";
        context.fillRect(Math.round(x), y, 2, 1);
      }
      return x;
    };
    const middle = fork(24, 0, Math.round(height / 2), 0);
    fork(middle, Math.round(height / 2), height, -1);
    fork(middle, Math.round(height / 2), Math.round(height * 0.8), 3);
  });
