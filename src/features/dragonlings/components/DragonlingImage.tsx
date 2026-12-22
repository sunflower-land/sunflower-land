import React from "react";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { DragonlingVisual } from "features/game/types/dragonlings";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import {
  DRAGONLING_IMAGE_SIZE,
  getDragonlingImage,
} from "../lib/dragonlingImage";

interface Props {
  visual: DragonlingVisual;
  /** Each art px is drawn this many game pixels wide. A whole number. */
  scale?: number;
}

/** One Dragonling, as a plain image. */
export const DragonlingImage: React.FC<Props> = ({ visual, scale = 1 }) => {
  const { t } = useAppTranslation();
  const pixels = Math.max(1, Math.round(scale)) * PIXEL_SCALE;

  return (
    <img
      src={getDragonlingImage(visual)}
      alt={t("dragonling.image.alt")}
      style={{
        width: DRAGONLING_IMAGE_SIZE.width * pixels,
        height: DRAGONLING_IMAGE_SIZE.height * pixels,
      }}
    />
  );
};
