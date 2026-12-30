import {
  drawLettering,
  loadLetteringFonts,
  measureLettering,
  standardFace,
} from "features/farmEngine/eventBanners/pixelLettering";
import { RIBBON_ART } from "features/farmEngine/eventBanners/ribbon";
import { newCanvas, toPng, type Photo } from "features/photoMode/lib/capture";
import {
  drawRibbon,
  FOOTER_TONES,
  loadImage,
} from "features/photoMode/lib/frame";

/**
 * The picture a player gets when their Bumpkin levels up, made to be saved
 * and shared: the Bumpkin, large and centred, the new level on the wooden
 * ribbon with their name under it, and the game's address along the bottom.
 *
 * Behind them is a wallpaper of one of their crops, and their crops and
 * collectibles are scattered either side. The colours, the crop and where things
 * fall are picked from the level, so each level's card looks a little
 * different and the same level always looks the same.
 */

export type LevelUpCard = {
  /** On the ribbon. */
  title: string;
  /** Under the ribbon; left out when the player has no name yet. */
  name?: string;
  /** Along the bottom. */
  footer: string;
  /** Icons stood either side of the name, for a rank earned (an ascension). */
  rank?: { icon: string; count: number };
  /** Picks the colours and where things fall. */
  seed: number;
  /** The Bumpkin's small idle sheet [animations.ts]: 20x19 frames. */
  bumpkinSheet: string;
  /** Item art of crops: the first makes the wallpaper, all of them fall. */
  crops: string[];
  /** Item art of the player's collectibles; those small enough fall too. */
  collectibles: string[];
};

/** The card, in art px, and the picture's pixels per art px. */
const WIDTH = 200;
const HEIGHT = 148;
const SCALE = 6;

const RIBBON_TOP = 4;
/** The name sits right under the ribbon's tails. */
const NAME_BASELINE = 41;
const FOOTER_BASELINE = HEIGHT - 4;
const TEXT_MARGIN = 6;
/** Rank icons: the most each side of the name, and the gap between them. */
const MOST_RANK_ICONS = 3;
const RANK_GAP = 2;
/** The top of a capital on the name's line. */
const NAME_TOP = NAME_BASELINE - 10;

const BUMPKIN = { width: 20, height: 19, scale: 4 };
/** Where the Bumpkin's feet stand. */
const FEET_Y = 126;

type Backdrop = { field: string; pattern: string };

/** Two close tones each, from the game art's own palette. */
const BACKDROPS: Backdrop[] = [
  { field: "#0099db", pattern: "#1f8ccc" },
  { field: "#feae34", pattern: "#f79a2a" },
  { field: "#b55088", pattern: "#a3457c" },
  { field: "#3a4466", pattern: "#323b5a" },
  { field: "#3e8948", pattern: "#357a41" },
  { field: "#f77622", pattern: "#e86a1c" },
  { field: "#68386c", pattern: "#5c3060" },
];

/** The wallpaper: the crop repeated on a brick-laid grid. */
const TILE = { width: 40, height: 34, scale: 2 };

/**
 * Where things fall, either side of the Bumpkin: the centre of each, before
 * it is nudged. Collectibles and crops take turns, so each side gets both.
 */
const FALL_SLOTS = [
  [22, 54],
  [178, 54],
  [154, 84],
  [46, 84],
  [22, 114],
  [178, 114],
];
const FALL_NUDGE = 4;
/** Small art falls doubled; anything bigger than this doesn't fall. */
const SMALL_ITEM = 32;
const LARGEST_ITEM = 40;

/** [mulberry32] the same numbers for the same level, every time. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

/** Art that doesn't load is only left out. */
const loadAll = (sources: string[]) =>
  Promise.allSettled(sources.map(loadImage)).then((results) =>
    results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    ),
  );

/** A line in the ribbon's own face, or a narrower one when it is too long. */
function faceThatFits(text: string) {
  const display = standardFace(text, "display");
  return measureLettering(text, display) <= WIDTH - TEXT_MARGIN * 2
    ? display
    : standardFace(text, "caption");
}

/** `image`'s shape filled with one colour. */
function silhouette(image: HTMLImageElement, color: string) {
  const { canvas, context } = newCanvas(
    image.naturalWidth,
    image.naturalHeight,
  );
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = "source-in";
  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function drawWallpaper(
  context: CanvasRenderingContext2D,
  backdrop: Backdrop,
  crop: HTMLImageElement | undefined,
) {
  context.fillStyle = backdrop.field;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  if (!crop) return;
  const shape = silhouette(crop, backdrop.pattern);
  const width = shape.width * TILE.scale;
  const height = shape.height * TILE.scale;
  for (let row = -1; row * TILE.height < HEIGHT; row++) {
    const shift = row % 2 === 0 ? 0 : TILE.width / 2;
    for (let column = -1; column * TILE.width < WIDTH; column++) {
      context.drawImage(
        shape,
        column * TILE.width + shift + Math.round((TILE.width - width) / 2),
        row * TILE.height + Math.round((TILE.height - height) / 2),
        width,
        height,
      );
    }
  }
}

function drawFalling(
  context: CanvasRenderingContext2D,
  images: (HTMLImageElement | undefined)[],
  random: () => number,
) {
  FALL_SLOTS.forEach(([slotX, slotY], index) => {
    const image = images[index];
    if (!image) return;
    const scale =
      Math.max(image.naturalWidth, image.naturalHeight) <= SMALL_ITEM ? 2 : 1;
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const nudge = () => Math.round((random() * 2 - 1) * FALL_NUDGE);
    const left = Math.max(
      2,
      Math.min(WIDTH - width - 2, Math.round(slotX + nudge() - width / 2)),
    );
    const top = Math.round(slotY + nudge() - height / 2);
    context.drawImage(image, left, top, width, height);
  });
}

/** A soft-cornered shadow under the Bumpkin. */
function drawShadow(
  context: CanvasRenderingContext2D,
  centreX: number,
  y: number,
  width: number,
) {
  context.save();
  context.globalAlpha = 0.3;
  context.fillStyle = "#181425";
  const left = Math.round(centreX - width / 2);
  context.fillRect(left + 4, y - 3, width - 8, 2);
  context.fillRect(left, y - 1, width, 3);
  context.fillRect(left + 4, y + 2, width - 8, 2);
  context.restore();
}

/** Draw the card and encode it; the caller revokes the URL. */
export async function drawLevelUpCard(card: LevelUpCard): Promise<Photo> {
  const { title, name, footer } = card;
  const nameFace = name ? faceThatFits(name) : undefined;
  const footerFace = standardFace(footer, "caption");
  await loadLetteringFonts(title + (name ?? "") + footer, [
    standardFace(title, "display"),
    footerFace,
    ...(nameFace ? [nameFace] : []),
  ]);

  // Without the Bumpkin or the ribbon there is no card.
  const [bumpkin, ribbonArt, [rankIcon], crops, collectibles] =
    await Promise.all([
      loadImage(card.bumpkinSheet),
      loadImage(RIBBON_ART),
      loadAll(card.rank ? [card.rank.icon] : []),
      loadAll(card.crops),
      loadAll(card.collectibles),
    ]);

  const { canvas, context } = newCanvas(WIDTH, HEIGHT);
  const random = seeded(card.seed);
  const backdrop = BACKDROPS[card.seed % BACKDROPS.length];
  const wallpaper =
    crops.length > 0 ? crops[card.seed % crops.length] : undefined;
  drawWallpaper(context, backdrop, wallpaper);
  // Each collectible falls once, on every other slot; crops fill the rest.
  const fits = (image: HTMLImageElement) =>
    Math.max(image.naturalWidth, image.naturalHeight) <= LARGEST_ITEM;
  const fallingCrops = crops.filter(fits);
  const fallingCollectibles = collectibles.filter(fits);
  let nextCrop = 0;
  const falling = FALL_SLOTS.map((_, slot) => {
    const collectible =
      slot % 2 === 0 ? fallingCollectibles[slot / 2] : undefined;
    return (
      collectible ??
      (fallingCrops.length > 0
        ? fallingCrops[nextCrop++ % fallingCrops.length]
        : undefined)
    );
  });
  drawFalling(context, falling, random);

  const centreX = WIDTH / 2;
  const bumpkinWidth = BUMPKIN.width * BUMPKIN.scale;
  const bumpkinHeight = BUMPKIN.height * BUMPKIN.scale;
  drawShadow(context, centreX, FEET_Y - 2, 48);
  context.drawImage(
    bumpkin,
    0,
    0,
    BUMPKIN.width,
    BUMPKIN.height,
    centreX - bumpkinWidth / 2,
    FEET_Y - bumpkinHeight,
    bumpkinWidth,
    bumpkinHeight,
  );

  drawRibbon(context, ribbonArt, title, centreX, RIBBON_TOP);
  if (name && nameFace) {
    drawLettering(
      context,
      name,
      nameFace,
      FOOTER_TONES,
      centreX,
      NAME_BASELINE,
    );
  }
  if (card.rank && rankIcon) {
    const count = Math.min(MOST_RANK_ICONS, card.rank.count);
    const step = rankIcon.naturalWidth + RANK_GAP;
    const nameWidth =
      name && nameFace ? measureLettering(name, nameFace) + RANK_GAP * 2 : 0;
    // Without a name the two groups meet in the middle.
    const half = Math.round(nameWidth / 2) + (name ? RANK_GAP : 0);
    const top = NAME_TOP + Math.round((10 - rankIcon.naturalHeight) / 2);
    for (let index = 0; index < count; index++) {
      context.drawImage(
        rankIcon,
        centreX - half - (index + 1) * step + RANK_GAP,
        top,
      );
      context.drawImage(rankIcon, centreX + half + index * step, top);
    }
  }
  drawLettering(
    context,
    footer,
    footerFace,
    FOOTER_TONES,
    centreX,
    FOOTER_BASELINE,
  );

  const picture = newCanvas(WIDTH * SCALE, HEIGHT * SCALE);
  picture.context.drawImage(canvas, 0, 0, WIDTH * SCALE, HEIGHT * SCALE);
  return {
    url: URL.createObjectURL(await toPng(picture.canvas)),
    artWidth: WIDTH,
    artHeight: HEIGHT,
  };
}
