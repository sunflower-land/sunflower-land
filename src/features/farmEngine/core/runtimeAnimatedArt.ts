import type { AnimatedArt } from "./animatedArt";
import { corsUrl } from "./corsUrl";
import { decodeGif, type DecodedGif } from "./gifDecoder";

/**
 * Animated art that can't be converted ahead of time: per-token CDN images
 * (each Bud, each NFT pet's sleeping and awake loop). There are thousands of
 * them, so instead of committed strips [scripts/gif-to-spritesheet.js] the
 * engine decodes the same GIF/WebP the DOM's <img> plays, in the browser,
 * with WebCodecs' ImageDecoder, and lays its composited frames out as a
 * sheet with their own delays.
 *
 * GIFs decode in script instead [gifDecoder.ts]: WebKit's ImageDecoder
 * loses their transparency. For other types, where ImageDecoder is missing
 * (older Safari) the art stays the still first frame the loader shows.
 */

/** Mobile GPUs top out at a 4096px texture [core/animated.ts]. */
const MAX_SHEET_DIM = 4096;

export type RuntimeAnimatedArt = AnimatedArt & {
  /**
   * The decoded frames, laid out row-major, unpadded. Pixel data rather than
   * a canvas: the browser wipes canvases with a lost WebGL context.
   */
  pixels: ImageData;
};

const decoded = new Map<string, RuntimeAnimatedArt>();
const pending = new Map<string, Promise<RuntimeAnimatedArt | undefined>>();
/** Still art and unsupported types: never decoded again this session. */
const settled = new Set<string>();

/** The decoded sheet for an art URL, once decodeAnimatedArt has finished. */
export const runtimeAnimatedArtFor = (url: string) => decoded.get(url);

type DecoderClass = {
  new (init: { data: ArrayBuffer; type: string }): ImageDecoderLike;
  isTypeSupported(type: string): Promise<boolean>;
};

type ImageDecoderLike = {
  tracks: {
    ready: Promise<void>;
    selectedTrack: { animated: boolean; frameCount: number } | null;
  };
  completed: Promise<void>;
  decode(options: { frameIndex: number }): Promise<{
    image: CanvasImageSource & {
      displayWidth: number;
      displayHeight: number;
      duration: number | null;
      close(): void;
    };
  }>;
  close(): void;
};

const decoderClass = () =>
  (globalThis as unknown as { ImageDecoder?: DecoderClass }).ImageDecoder;

/** Can this browser decode animated art at runtime? */
export const canDecodeAnimatedArt = () => !!decoderClass();

/**
 * The art's real type, read from its magic bytes the way an <img> sniffs it.
 * The bud CDN serves GIF data as `image/webp` from `.webp` URLs, so neither
 * the header nor the extension can be trusted.
 */
const typeFor = (url: string, header: string | null, data: ArrayBuffer) => {
  const magic = String.fromCharCode(...new Uint8Array(data.slice(0, 12)));
  if (magic.startsWith("GIF8")) return "image/gif";
  if (magic.startsWith("RIFF") && magic.slice(8, 12) === "WEBP") {
    return "image/webp";
  }
  if (magic.startsWith("\x89PNG")) return "image/png";
  const type = header?.split(";")[0].trim();
  if (type?.startsWith("image/")) return type;
  return /\.gif(\?|$)/i.test(url) ? "image/gif" : "image/webp";
};

/**
 * The first frame as the browser's own <img> decoder draws it, at the given
 * size — the still the loader shows and the DOM farm plays.
 */
async function stillAlpha(
  data: ArrayBuffer,
  type: string,
  width: number,
  height: number,
): Promise<Uint8ClampedArray | undefined> {
  const url = URL.createObjectURL(new Blob([data], { type }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return undefined;
    ctx.drawImage(image, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height).data;
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Does the decoded first frame keep the art's transparency? WebKit's
 * ImageDecoder can hand back frames that lose it — iOS players saw buds as a
 * black square with the bud inside, or as nothing but the shadow — while
 * its <img> draws the same file correctly. Compared pixel by pixel on
 * opacity only (colours may differ by a rounding step), allowing a few
 * edge pixels of slack.
 */
const keepsTransparency = (
  decodedFrame: Uint8ClampedArray,
  still: Uint8ClampedArray,
) => {
  let mismatched = 0;
  for (let index = 3; index < still.length; index += 4) {
    if ((decodedFrame[index] === 0) !== (still[index] === 0)) mismatched++;
  }
  return mismatched <= Math.max(4, still.length / 4 / 100);
};

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/** Lay decoded frames out as a sheet, like the ImageDecoder path below. */
function sheetFromGif(
  url: string,
  gif: DecodedGif,
): RuntimeAnimatedArt | undefined {
  const { width: frameWidth, height: frameHeight, frames } = gif;
  if (frames.length < 2) return undefined;
  const cols = Math.max(
    1,
    Math.min(frames.length, Math.floor(MAX_SHEET_DIM / frameWidth)),
  );
  const rows = Math.ceil(frames.length / cols);
  if (frameWidth > MAX_SHEET_DIM || rows * frameHeight > MAX_SHEET_DIM) {
    return undefined;
  }
  const canvas = document.createElement("canvas");
  canvas.width = cols * frameWidth;
  canvas.height = rows * frameHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return undefined;
  frames.forEach((frame, index) => {
    ctx.putImageData(
      new ImageData(frame.rgba, frameWidth, frameHeight),
      (index % cols) * frameWidth,
      Math.floor(index / cols) * frameHeight,
    );
  });
  const delays = frames.map((frame) => frame.delayMs);
  const nominal = median(delays) || 100;
  const uniform = delays.every((delay) => delay === delays[0]);
  return {
    sheet: `runtime-anim:${url}`,
    frameWidth,
    frameHeight,
    frames: frames.length,
    fps: 1000 / nominal,
    delays: uniform ? delays.map(() => nominal) : delays,
    pixels: ctx.getImageData(0, 0, canvas.width, canvas.height),
  };
}

async function decode(url: string): Promise<RuntimeAnimatedArt | undefined> {
  const Decoder = decoderClass();

  // Network trouble throws, so a later request tries again.
  const response = await fetch(corsUrl(url), { mode: "cors" });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const data = await response.arrayBuffer();
  const type = typeFor(url, response.headers.get("content-type"), data);

  // GIFs (every bud) decode in script on every browser [gifDecoder.ts].
  if (type === "image/gif") {
    const gif = decodeGif(data);
    return gif ? sheetFromGif(url, gif) : undefined;
  }

  if (!Decoder) return undefined;
  if (!(await Decoder.isTypeSupported(type))) return undefined;

  const decoder = new Decoder({ data, type });
  try {
    await decoder.tracks.ready;
    // The whole file is in memory, so the frame count is final once parsed.
    await decoder.completed;
    const track = decoder.tracks.selectedTrack;
    if (!track?.animated || track.frameCount < 2) return undefined;

    const frames = track.frameCount;
    const first = await decoder.decode({ frameIndex: 0 });
    const frameWidth = first.image.displayWidth;
    const frameHeight = first.image.displayHeight;
    const cols = Math.max(
      1,
      Math.min(frames, Math.floor(MAX_SHEET_DIM / frameWidth)),
    );
    const rows = Math.ceil(frames / cols);
    if (frameWidth > MAX_SHEET_DIM || rows * frameHeight > MAX_SHEET_DIM) {
      first.image.close();
      return undefined;
    }

    const canvas = document.createElement("canvas");
    canvas.width = cols * frameWidth;
    canvas.height = rows * frameHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      first.image.close();
      return undefined;
    }

    // Only animate from frames that look like the browser's own still;
    // otherwise the art stays that still [BudRenderer / PetRenderer].
    ctx.drawImage(first.image, 0, 0);
    const still = await stillAlpha(data, type, frameWidth, frameHeight);
    const decodedFrame = ctx.getImageData(0, 0, frameWidth, frameHeight).data;
    if (!still || !keepsTransparency(decodedFrame, still)) {
      first.image.close();
      return undefined;
    }
    // The loop below draws frame 0 into this cell again. Drawing it over the
    // check's copy would double every semi-transparent pixel (the baked
    // shadow), so frame 0's shadow came out darker and flashed each loop.
    ctx.clearRect(0, 0, frameWidth, frameHeight);

    const delays: number[] = [];
    for (let index = 0; index < frames; index++) {
      // decode() hands back each frame fully composited (disposal applied).
      const { image } =
        index === 0 ? first : await decoder.decode({ frameIndex: index });
      ctx.drawImage(
        image,
        (index % cols) * frameWidth,
        Math.floor(index / cols) * frameHeight,
      );
      // VideoFrame durations are in microseconds.
      delays.push(Math.round((image.duration ?? 0) / 1000));
      image.close();
    }

    const nominal = median(delays) || 100;
    const uniform = delays.every((delay) => delay === delays[0]);
    return {
      sheet: `runtime-anim:${url}`,
      frameWidth,
      frameHeight,
      frames,
      fps: 1000 / nominal,
      // Uniform art plays at its exact delay too: an integer fps would drift.
      delays: uniform ? delays.map(() => nominal) : delays,
      pixels: ctx.getImageData(0, 0, canvas.width, canvas.height),
    };
  } finally {
    decoder.close();
  }
}

/**
 * Decode an art URL's animation once per session. Resolves with the sheet
 * (or undefined when the art is still, unsupported or unreachable).
 */
export function decodeAnimatedArt(
  url: string,
): Promise<RuntimeAnimatedArt | undefined> {
  const done = decoded.get(url);
  if (done) return Promise.resolve(done);
  if (settled.has(url)) return Promise.resolve(undefined);
  let request = pending.get(url);
  if (!request) {
    request = decode(url).then(
      (art) => {
        pending.delete(url);
        if (art) decoded.set(url, art);
        else settled.add(url);
        return art;
      },
      () => {
        pending.delete(url);
        return undefined;
      },
    );
    pending.set(url, request);
  }
  return request;
}
