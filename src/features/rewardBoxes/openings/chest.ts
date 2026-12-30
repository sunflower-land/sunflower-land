import {
  BOX_SCALE,
  CENTRE,
  CHEST_GLOWS,
  GROUND,
  type Glow,
  type OpeningScene,
  drawOpening,
  drawPrizes,
  drawRays,
  drawRows,
  drawShadow,
  drawSparks,
  easeOut,
  easeOutBack,
  getPrizesHeight,
  getSilhouette,
  progress,
} from "./stage";
import type { Keys } from "features/game/types/game";

/**
 * Chest: the lid rattles with light leaking out from under it, then flies off
 * and the prize rises out of the chest. The light is the colour of the tier.
 */

const SHAKE_MS = 650;
const FLASH_MS = 60;
const RISE_MS = 340;
const LID_MS = 560;

/** Art-pixels of the inside that show once the lid is gone. */
const OPENING_ROWS = 3;

type Chest = {
  glow: Glow;
  /** Better chests throw more sparks. */
  sparks: number;
  /** Rows of the art that are lid. */
  lid: number;
  /** Rows of the art that are chest. The rest is a painted shadow. */
  body: number;
};

const CHESTS: Record<Keys, Chest> = {
  "Treasure Key": { glow: CHEST_GLOWS.silver, sparks: 18, lid: 9, body: 16 },
  "Rare Key": { glow: CHEST_GLOWS.green, sparks: 32, lid: 9, body: 16 },
  "Luxury Key": { glow: CHEST_GLOWS.gold, sparks: 52, lid: 10, body: 17 },
};

const burstAt = (openedAt: number, prizeAt: number) =>
  Math.max(openedAt + SHAKE_MS, prizeAt + FLASH_MS);

const createScene = ({ glow, sparks, lid, body }: Chest): OpeningScene => ({
  revealedAt: (openedAt, prizeAt) => burstAt(openedAt, prizeAt) + RISE_MS,

  draw: ({ ctx, now, openedAt, prizeAt, box, prizes }) => {
    const baseHeight = (body - lid) * BOX_SCALE;
    const burst =
      openedAt === undefined || prizeAt === undefined
        ? Infinity
        : burstAt(openedAt, prizeAt);

    if (now < burst) {
      const isOpening = openedAt !== undefined;
      // Squash on the tap, then rattle harder until the prize is known.
      const strain = isOpening ? progress(now, openedAt, SHAKE_MS) : 0;
      const squash = isOpening ? (1 - progress(now, openedAt, 120)) * 0.16 : 0;
      const side = Math.floor(now / 40) % 2 === 0 ? -1 : 1;
      const x = isOpening ? CENTRE.x + side * (1 + strain * 3) : CENTRE.x;
      // Whole art-pixels, so the lid hops instead of sliding.
      const lift = Math.round(strain * [0, 1, 2, 1][Math.floor(now / 70) % 4]);

      drawShadow(ctx, 100 + strain * 12);
      if (!box) return;

      const sprite = now > burst - FLASH_MS ? getSilhouette(box) : box;
      const scale = { scaleX: 1 + squash, scaleY: 1 - squash };
      const seam = GROUND - baseHeight * scale.scaleY;

      drawOpening(ctx, {
        x,
        bottom: seam,
        width: box.width * BOX_SCALE * scale.scaleX,
        height: lift * BOX_SCALE,
        hasRim: false,
        glow,
      });
      drawRows(ctx, sprite, {
        from: lid,
        to: body,
        x,
        bottom: GROUND,
        ...scale,
      });
      drawRows(ctx, sprite, {
        from: 0,
        to: lid,
        x,
        bottom: seam - lift * BOX_SCALE,
        ...scale,
      });
      return;
    }

    const age = now - burst;
    const rise = progress(now, burst, RISE_MS);
    const bob = age > RISE_MS ? Math.sin((age - RISE_MS) / 320) * 3 : 0;
    const seam = GROUND - baseHeight;

    drawRays(ctx, now, easeOut(progress(now, burst, 320)), undefined, glow);
    drawShadow(ctx, 100);

    if (box) {
      drawOpening(ctx, {
        bottom: seam,
        width: box.width * BOX_SCALE,
        height: OPENING_ROWS * BOX_SCALE,
        hasRim: true,
        glow,
      });
      drawRows(ctx, box, { from: lid, to: body, bottom: GROUND });

      if (age < LID_MS) {
        const seconds = age / 1000;
        const shrink = 1 - easeOut(Math.max(0, age - 260) / (LID_MS - 260));
        drawRows(ctx, box, {
          from: 0,
          to: lid,
          x: CENTRE.x + 210 * seconds,
          bottom: seam - 520 * seconds + 1100 * seconds * seconds,
          scaleX: shrink,
          scaleY: shrink,
          // Turn in steps so it reads as sprite animation.
          angle: (Math.floor(age / 50) * Math.PI) / 8,
        });
      }
    }

    drawSparks(ctx, age, { y: seam, count: sparks, glow });
    // Out of the chest, to float just above it.
    const top = seam - 8 - getPrizesHeight(prizes.length) / 2;
    drawPrizes(ctx, prizes, {
      y: seam + (top - seam) * easeOut(rise) + bob,
      scale: 0.25 + 0.75 * easeOutBack(rise),
    });
  },
});

export const CHEST_SCENES: Record<Keys, OpeningScene> = {
  "Treasure Key": createScene(CHESTS["Treasure Key"]),
  "Rare Key": createScene(CHESTS["Rare Key"]),
  "Luxury Key": createScene(CHESTS["Luxury Key"]),
};

// The beach sprite has five lid rows and four rows of painted shadow.
export const PIRATE_CHEST_SCENE = createScene({
  glow: CHEST_GLOWS.gold,
  sparks: CHESTS["Luxury Key"].sparks,
  lid: 5,
  body: 16,
});
