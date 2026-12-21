import { getWearableArtId } from "features/game/types/wearableReplicas";
import React, { useContext, useState } from "react";
import Spritesheet from "components/animation/SpriteAnimator";
import classNames from "classnames";
import type {
  BumpkinBody,
  BumpkinHair,
  BumpkinBackground,
  BumpkinShoe,
  BumpkinTool,
  BumpkinAura,
} from "features/game/types/bumpkin";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { BumpkinParts } from "lib/utils/tokenUriBuilder";
import { ZoomContext } from "components/ZoomProvider";
import { SpringValue } from "@react-spring/web";
import { ITEM_IDS } from "features/game/types/bumpkin";
import { CONFIG } from "lib/config";
import { getNPCArt } from "lib/npcArt";
import {
  getAnimatedWebpUrl,
  getAnimationUrl,
} from "features/world/lib/animations";
import silhouette from "assets/npcs/silhouette.webp";

const FRAME_HEIGHT = 19;
const AURA_WIDTH = 160 / 8;
const AURA_STEPS = 8;

export type NPCParts = Omit<
  BumpkinParts,
  "background" | "hair" | "body" | "shoes" | "tool" | "aura"
> & {
  background: BumpkinBackground;
  hair: BumpkinHair;
  body: BumpkinBody;
  shoes: BumpkinShoe;
  tool: BumpkinTool;
  aura?: BumpkinAura;
};

interface NPCProps {
  parts: Partial<NPCParts>;
  width?: number;
  // Set to true if an NPC is manually placed on the island (e.g. Bumpkin or FarmHand)
  isManuallyPlaced?: boolean;
  flipped?: boolean;
}

export const NPCPlaceable: React.FC<NPCProps & { onClick?: () => void }> = ({
  parts,
  onClick,
  width = PIXEL_SCALE * 16, // Default to original width if not passed
  isManuallyPlaced = false,
  flipped = false,
}) => {
  const { scale } = useContext(ZoomContext);

  const idle = getAnimatedWebpUrl(parts, ["idle-small"]);
  const auraBack =
    parts.aura &&
    `${CONFIG.PROTECTED_IMAGE_URL}/aura/back/${getWearableArtId(ITEM_IDS[parts.aura])}.png`;
  const auraFront =
    parts.aura &&
    `${CONFIG.PROTECTED_IMAGE_URL}/aura/front/${getWearableArtId(ITEM_IDS[parts.aura])}.png`;

  const height = isManuallyPlaced ? width : width * 2;
  const frontAuraTop = width * 0.3 * (isManuallyPlaced ? -1 : 1);
  const backAuraTop = width * 0.125 * (isManuallyPlaced ? -1 : 1);

  return (
    <div
      className={classNames("absolute", {
        "cursor-pointer hover:img-highlight": !!onClick,
      })}
      onClick={() => !!onClick && onClick()}
      style={{
        width: `${width}px`, // Use passed width for character
        height: `${height}px`, // Adjust height based on the width
      }}
    >
      {auraBack && (
        <Spritesheet
          className="absolute w-full inset-0 pointer-events-none"
          style={{
            width: `${width * 1.25}px`,
            top: `${backAuraTop}px`,
            left: `${width * -0.125}px`,
            imageRendering: "pixelated",
            transform: flipped ? "scaleX(-1)" : undefined,
          }}
          image={auraBack}
          widthFrame={AURA_WIDTH}
          heightFrame={FRAME_HEIGHT}
          zoomScale={scale}
          steps={AURA_STEPS}
          fps={14}
          autoplay={true}
          loop={true}
        />
      )}
      <div
        className="absolute w-full inset-0 pointer-events-none"
        style={{
          width: `${width * 1.25}px`,
          top: `${width * 0.31 * (isManuallyPlaced ? -1 : 1)}px`,
          left: `${width * -0.125}px`,
          imageRendering: "pixelated",
          transform: flipped ? "scaleX(-1)" : undefined,
        }}
      >
        <img src={idle} style={{ width: `${width * 1.25}px` }} />
      </div>

      {auraFront && (
        <Spritesheet
          className="absolute w-full inset-0 pointer-events-none"
          style={{
            width: `${width * 1.25}px`,
            top: `${frontAuraTop}px`,
            left: `${width * -0.125}px`,
            imageRendering: "pixelated",
            transform: flipped ? "scaleX(-1)" : undefined,
          }}
          image={auraFront}
          widthFrame={AURA_WIDTH}
          heightFrame={FRAME_HEIGHT}
          zoomScale={scale}
          steps={AURA_STEPS}
          fps={14}
          autoplay={true}
          loop={true}
        />
      )}
    </div>
  );
};

export const NPCIcon: React.FC<NPCProps> = ({
  parts,
  width = PIXEL_SCALE * 14, // Default to original width if not passed
}) => {
  const [loaded, setLoaded] = useState(false);
  const idle =
    getNPCArt(parts)?.icon ?? getAnimatedWebpUrl(parts, ["idle-small"]);
  const auraBack =
    parts.aura &&
    `${CONFIG.PROTECTED_IMAGE_URL}/aura/back/${getWearableArtId(ITEM_IDS[parts.aura])}.png`;
  const auraFront =
    parts.aura &&
    `${CONFIG.PROTECTED_IMAGE_URL}/aura/front/${getWearableArtId(ITEM_IDS[parts.aura])}.png`;

  return (
    // The auras are absolutely positioned, so the icon itself must be their
    // containing block - otherwise they anchor to whatever positioned parent
    // the caller happens to have, and drift when that parent centres the icon.
    <div className="relative" style={{ width: `${width}px` }}>
      {auraBack && (
        <Spritesheet
          className="absolute w-full inset-0 pointer-events-none"
          style={{
            width: `${width}px`,
            top: `${width * -0.21}px`,
            imageRendering: "pixelated",
          }}
          image={auraBack}
          widthFrame={AURA_WIDTH}
          heightFrame={FRAME_HEIGHT}
          zoomScale={new SpringValue(1)}
          steps={AURA_STEPS}
          fps={14}
          autoplay={true}
          loop={true}
        />
      )}
      <div
        className="w-full inset-0 pointer-events-none"
        style={{
          width: `${width}px`,
          imageRendering: "pixelated",
        }}
      >
        <div
          className="relative"
          style={{ width: `${width}px`, height: `${width}px` }}
        >
          <img
            id="idle"
            src={idle}
            style={{ width: `${width}px` }}
            onLoad={() => setLoaded(true)}
          />
          {!loaded && (
            <img
              id="silhouette"
              src={silhouette}
              className="w-3/5 absolute top-1.5 left-1.5"
            />
          )}
        </div>
      </div>
      {auraFront && (
        <Spritesheet
          className="absolute w-full inset-0 pointer-events-none"
          style={{
            width: `${width}px`,
            top: `${width * 0.14}px`,
            imageRendering: "pixelated",
          }}
          image={auraFront}
          widthFrame={AURA_WIDTH}
          heightFrame={FRAME_HEIGHT}
          zoomScale={new SpringValue(1)}
          steps={AURA_STEPS}
          fps={14}
          autoplay={true}
          loop={true}
        />
      )}
    </div>
  );
};

export const NPCFixed: React.FC<NPCProps & { width: number }> = ({
  parts,
  width,
}) => {
  const idle = getAnimationUrl(parts, ["idle-small"]);
  const auraBack =
    parts.aura &&
    `${CONFIG.PROTECTED_IMAGE_URL}/aura/back/${getWearableArtId(ITEM_IDS[parts.aura])}.png`;
  const auraFront =
    parts.aura &&
    `${CONFIG.PROTECTED_IMAGE_URL}/aura/front/${getWearableArtId(ITEM_IDS[parts.aura])}.png`;

  return (
    <div
      className="relative overflow-hidden"
      style={{
        imageRendering: "pixelated",
        width: `${width}px`,
        height: `${width}px`,
      }}
    >
      {auraBack && (
        <img
          src={auraBack}
          className="block absolute"
          style={{
            transform: "scale(9)",
            top: `${PIXEL_SCALE * 6}px`,
            left: "400%",
          }}
        />
      )}
      <img
        src={idle}
        className="block absolute"
        style={{
          transform: "scale(9)",
          top: `${PIXEL_SCALE * 6}px`,
          left: "400%",
        }}
      />
      {auraFront && (
        <img
          src={auraFront}
          className="block absolute"
          style={{
            transform: "scale(9)",
            top: `${PIXEL_SCALE * 6}px`,
            left: "400%",
          }}
        />
      )}
    </div>
  );
};
