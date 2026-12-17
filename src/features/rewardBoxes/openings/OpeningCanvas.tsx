import React, { useEffect, useRef } from "react";

import { pop } from "./pop";
import { type OpeningScene, type Sprite, STAGE } from "./stage";

/** Never hold a prize back for art that is slow to load. */
const IMAGE_TIMEOUT_MS = 800;

/** Far enough past the last beat that everything has settled. */
const STILL_MS = 10_000;

/**
 * Shared between boxes. Everything a box can contain loads while it is on
 * screen, so the prize's picture is ready before the server names it.
 */
const imageCache = new Map<string, Promise<Sprite | undefined>>();

const loadImage = (src: string) => {
  const cached = imageCache.get(src);
  if (cached) return cached;

  const loading = new Promise<Sprite | undefined>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => {
      imageCache.delete(src);
      resolve(undefined);
    };
    image.src = src;
  });
  imageCache.set(src, loading);
  return loading;
};

const loadImages = async (sources: string[]) =>
  (await Promise.all(sources.map(loadImage))).filter(
    (image): image is Sprite => !!image,
  );

interface Props {
  box: string;
  /** Pictures of what the box can contain, to load ahead of the prize. */
  pool: string[];
  /** Pictures of what the player won, once the server has said. */
  prizes?: string[];
  isOpened: boolean;
  /** Skip the motion and show the prize as soon as it is known. */
  isStill: boolean;
  /** How it opens. */
  scene?: OpeningScene;
  onRevealed: () => void;
}

/**
 * Plays an opening. Mount a new one (change its `key`) for each box: the
 * timeline starts at mount and only runs forwards.
 */
export const OpeningCanvas: React.FC<Props> = ({
  box,
  pool,
  prizes,
  isOpened,
  isStill,
  scene = pop,
  onRevealed,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sprites = useRef<{ box?: Sprite; prizes?: Sprite[] }>({});
  const latest = useRef({ isOpened, isStill, scene, onRevealed });

  useEffect(() => {
    latest.current = { isOpened, isStill, scene, onRevealed };
  }, [isOpened, isStill, scene, onRevealed]);

  const poolKey = pool.join("|");
  useEffect(() => {
    loadImage(box).then((image) => {
      sprites.current.box = image;
    });
    loadImages(poolKey.split("|"));
  }, [box, poolKey]);

  const prizeKey = prizes?.join("|");
  useEffect(() => {
    if (prizeKey === undefined) return;

    loadImages(prizeKey.split("|")).then((images) => {
      sprites.current.prizes = images;
    });

    // Carry on without the picture. It still appears if it turns up later.
    const timeout = setTimeout(() => {
      sprites.current.prizes ??= [];
    }, IMAGE_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [prizeKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = STAGE.width * ratio;
    canvas.height = STAGE.height * ratio;

    let request = 0;
    let startedAt: number | undefined;
    let openedAt: number | undefined;
    let prizeAt: number | undefined;
    let hasRevealed = false;
    let stillFrame: string | undefined;

    const tick = (time: number) => {
      request = requestAnimationFrame(tick);

      startedAt ??= time;
      const now = time - startedAt;
      const { isOpened, isStill, scene, onRevealed } = latest.current;

      if (isOpened) openedAt ??= now;
      if (openedAt !== undefined && sprites.current.prizes) prizeAt ??= now;

      // With animations off, only draw again when there is something new to show.
      const { box, prizes } = sprites.current;
      const frame = [openedAt, prizeAt, !!box, prizes?.length].join("|");
      if (isStill && frame === stillFrame) return;
      stillFrame = isStill ? frame : undefined;

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, STAGE.width, STAGE.height);
      ctx.imageSmoothingEnabled = false;

      const isRevealed =
        openedAt !== undefined &&
        prizeAt !== undefined &&
        (isStill || now >= scene.revealedAt(openedAt, prizeAt));

      scene.draw({
        ctx,
        // One fixed moment, long after the last beat has finished.
        now: isStill ? (prizeAt ?? openedAt ?? 0) + STILL_MS : now,
        openedAt,
        prizeAt,
        box,
        prizes: prizes ?? [],
      });

      if (isRevealed && !hasRevealed) {
        hasRevealed = true;
        onRevealed();
      }
    };

    request = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(request);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none"
      style={{ width: STAGE.width, height: STAGE.height }}
    />
  );
};
