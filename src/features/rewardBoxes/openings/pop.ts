import {
  BOX_SCALE,
  CENTRE,
  GROUND,
  type Frame,
  type OpeningScene,
  drawBox,
  drawPrizes,
  drawRays,
  drawShadow,
  drawSparks,
  easeOut,
  easeOutBack,
  getSilhouette,
  noise,
  progress,
} from "./stage";

/**
 * Pop: one tap, the box strains, then shatters into its own pixels with the
 * prize already in the middle of the blast.
 */

const SHAKE_MS = 280;
const FLASH_MS = 60;
const RISE_MS = 260;

const burstAt = (openedAt: number, prizeAt: number) =>
  Math.max(openedAt + SHAKE_MS, prizeAt + FLASH_MS);

/** Breaks the box art into 4x4 pixel shards and throws them outwards. */
const drawShards = ({ ctx, box }: Frame, age: number) => {
  const life = 520;
  if (!box || age > life) return;

  const size = 4;
  const seconds = age / 1000;
  const shrink = 1 - easeOut(Math.max(0, age - 200) / (life - 200)) * 0.9;
  const left = CENTRE.x - (box.width * BOX_SCALE) / 2;
  const top = GROUND - box.height * BOX_SCALE;

  for (let sy = 0; sy < box.height; sy += size) {
    for (let sx = 0; sx < box.width; sx += size) {
      const seed = sy * box.width + sx;
      const width = Math.min(size, box.width - sx);
      const height = Math.min(size, box.height - sy);
      const x = left + (sx + width / 2) * BOX_SCALE;
      const y = top + (sy + height / 2) * BOX_SCALE;
      const angle =
        Math.atan2(y - (top + GROUND) / 2, x - CENTRE.x) +
        (noise(seed) - 0.5) * 0.8;
      const speed = 320 + noise(seed + 9) * 380;
      const drawn = BOX_SCALE * shrink;

      ctx.drawImage(
        box,
        sx,
        sy,
        width,
        height,
        x + Math.cos(angle) * speed * seconds - (width * drawn) / 2,
        y +
          (Math.sin(angle) * speed - 90) * seconds +
          900 * seconds * seconds -
          (height * drawn) / 2,
        width * drawn,
        height * drawn,
      );
    }
  }
};

export const pop: OpeningScene = {
  revealedAt: (openedAt, prizeAt) => burstAt(openedAt, prizeAt) + RISE_MS,

  draw: (frame) => {
    const { ctx, now, openedAt, prizeAt, box, prizes } = frame;

    if (openedAt === undefined) {
      const breath = Math.sin(now / 260) * 0.025;
      drawShadow(ctx, 110);
      if (box) drawBox(ctx, box, { scaleX: 1 - breath, scaleY: 1 + breath });
      return;
    }

    const burst = prizeAt === undefined ? Infinity : burstAt(openedAt, prizeAt);

    if (now < burst) {
      // Squash on the tap, then strain harder until the prize is known.
      const strain = progress(now, openedAt, SHAKE_MS);
      const squash = (1 - progress(now, openedAt, 120)) * 0.16;
      const side = Math.floor(now / 36) % 2 === 0 ? -1 : 1;
      const options = {
        x: CENTRE.x + side * (1 + strain * 4),
        scaleX: 1 + squash + strain * 0.1,
        scaleY: 1 - squash + strain * 0.1,
      };

      drawShadow(ctx, 110 + strain * 12);
      if (box) {
        const isFlash = now > burst - FLASH_MS;
        drawBox(ctx, isFlash ? getSilhouette(box) : box, options);
      }
      return;
    }

    const age = now - burst;
    const bob = age > RISE_MS ? Math.sin((age - RISE_MS) / 320) * 3 : 0;

    drawRays(ctx, now, easeOut(progress(now, burst, 320)));
    drawShards(frame, age);
    drawSparks(ctx, age, { y: CENTRE.y });
    drawPrizes(ctx, prizes, {
      y: CENTRE.y - 20 + bob,
      scale: 0.35 + 0.65 * easeOutBack(progress(now, burst, RISE_MS)),
    });
  },
};
