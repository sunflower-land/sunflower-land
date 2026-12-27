import React, { type JSX } from "react";

import { PIXEL_SCALE, SQUARE_WIDTH } from "features/game/lib/constants";
import {
  RESOURCE_DIMENSIONS,
  type ResourceName,
  type TreeName,
} from "features/game/types/resources";
import { SUNNYSIDE } from "assets/sunnyside";
import { ITEM_DETAILS } from "features/game/types/images";
import { TREE_SIZE_VARIANTS, TREE_VARIANTS } from "../lib/alternateArt";
import { getCurrentBiome } from "../biomes/biomes";
import type { GameState, TemperateSeasonName } from "features/game/types/game";

/** The 2x2 footprint a tree sprite is laid out against, in game pixels. */
const TREE_TILE_WIDTH = RESOURCE_DIMENSIONS.Tree.width * SQUARE_WIDTH;
const TREE_TILE_HEIGHT = RESOURCE_DIMENSIONS.Tree.height * SQUARE_WIDTH;

export interface ResourceProps {
  name: ResourceName;
  id: string;
  index: number;
  readyAt: number;
  createdAt: number;
  x: number;
  y: number;
}

// Used for placing
export const READONLY_RESOURCE_COMPONENTS = ({
  season,
  island,
}: {
  season: TemperateSeasonName;
  island: GameState["island"];
}): Record<ResourceName, () => JSX.Element> => {
  const currentBiome = getCurrentBiome(island);

  // Ascension trees and desert's ancient/sacred cacti are drawn on their own
  // canvas rather than the shared 26x34 one, so the sprite drives its layout.
  // It sits in normal flow from the top of the tile, hence offsetting it to
  // centre the trunk and drop the base onto the bottom of that tile.
  const treeStyle = (tree: TreeName) => {
    const { width, height } = TREE_SIZE_VARIANTS(currentBiome, season, tree);

    return {
      width: `${PIXEL_SCALE * width}px`,
      bottom: `${PIXEL_SCALE * (height - TREE_TILE_HEIGHT)}px`,
      left: `${PIXEL_SCALE * ((TREE_TILE_WIDTH - width) / 2)}px`,
    };
  };

  return {
    "Crop Plot": () => (
      <div
        className="relative"
        style={{
          width: `${PIXEL_SCALE * 20}px`,
          bottom: `${PIXEL_SCALE * 4}px`,
          right: `${PIXEL_SCALE * 2}px`,
        }}
      >
        <img
          src={SUNNYSIDE.resource.plot}
          style={{
            width: `${PIXEL_SCALE * 20}px`,
          }}
        />
      </div>
    ),
    "Gold Rock": () => (
      <div
        className="relative pointer-events-none"
        style={{
          width: `${PIXEL_SCALE * 14}px`,
          top: `${PIXEL_SCALE * 3}px`,
          left: `${PIXEL_SCALE * 1}px`,
        }}
      >
        <img
          src={ITEM_DETAILS["Gold Rock"].image}
          style={{
            width: `${PIXEL_SCALE * 14}px`,
            top: `${PIXEL_SCALE * 3}px`,
            left: `${PIXEL_SCALE * 1}px`,
          }}
        />
      </div>
    ),
    "Iron Rock": () => (
      <img
        src={ITEM_DETAILS["Iron Rock"].image}
        className="relative pointer-events-none"
        style={{
          width: `${PIXEL_SCALE * 14}px`,
          top: `${PIXEL_SCALE * 3}px`,
          left: `${PIXEL_SCALE * 1}px`,
        }}
      />
    ),
    "Stone Rock": () => (
      <img
        src={ITEM_DETAILS["Stone Rock"].image}
        className="relative pointer-events-none"
        style={{
          width: `${PIXEL_SCALE * 14}px`,
          // Align the base stone rock with the gold/iron rocks so that the
          // shared strike animation lines up without a visible jump.
          top: `${PIXEL_SCALE * 3}px`,
          left: `${PIXEL_SCALE * 1}px`,
        }}
      />
    ),
    "Fused Stone Rock": () => (
      <img
        src={ITEM_DETAILS["Fused Stone Rock"].image}
        className="relative pointer-events-none"
        style={{
          width: `${PIXEL_SCALE * 15}px`,
          top: `${PIXEL_SCALE}px`,
          left: `${PIXEL_SCALE * 0.238}px`,
        }}
      />
    ),
    "Reinforced Stone Rock": () => (
      <img
        src={ITEM_DETAILS["Reinforced Stone Rock"].image}
        className="relative pointer-events-none"
        style={{
          width: `${PIXEL_SCALE * 15}px`,
          top: `${PIXEL_SCALE * -0.523}px`,
          left: `${PIXEL_SCALE * 0.62}px`,
        }}
      />
    ),
    "Crimstone Rock": () => (
      <img
        src={ITEM_DETAILS["Crimstone Rock"].image}
        className="relative"
        style={{
          width: `${PIXEL_SCALE * 24}px`,
          top: `${PIXEL_SCALE * 3}px`,
          left: `${PIXEL_SCALE * 4}px`,
        }}
      />
    ),
    "Oil Reserve": () => (
      <img
        src={ITEM_DETAILS["Oil Reserve"].image}
        className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2"
        style={{
          width: `${PIXEL_SCALE * 30}px`,
        }}
      />
    ),
    Tree: () => (
      <img
        src={TREE_VARIANTS(currentBiome, season, "Tree")}
        className="relative pointer-events-none"
        style={treeStyle("Tree")}
      />
    ),
    "Fruit Patch": () => (
      <img
        src={ITEM_DETAILS["Fruit Patch"].image}
        className="absolute"
        style={{
          width: `${PIXEL_SCALE * 30}px`,
          top: `${PIXEL_SCALE * 2}px`,
          left: `${PIXEL_SCALE * 1}px`,
        }}
      />
    ),
    Boulder: () => (
      <img
        src={SUNNYSIDE.resource.boulder}
        className="absolute h-auto w-full"
        style={{
          width: `${PIXEL_SCALE * 32}px`,
          bottom: `${PIXEL_SCALE * -4}px`,
        }}
      />
    ),
    Beehive: () => (
      <img
        src={ITEM_DETAILS["Beehive"].image}
        className="absolute bottom-0 h-auto w-full"
        style={{
          width: `${PIXEL_SCALE * 16}px`,
        }}
      />
    ),
    "Flower Bed": () => (
      <img
        src={ITEM_DETAILS["Flower Bed"].image}
        className="absolute bottom-0 h-auto w-full"
        style={{
          width: `${PIXEL_SCALE * 48}px`,
        }}
      />
    ),
    "Sunstone Rock": () => (
      <img
        src={ITEM_DETAILS["Sunstone Rock"].image}
        className="absolute h-auto w-full"
        style={{
          width: `${PIXEL_SCALE * 24}px`,
          bottom: `${PIXEL_SCALE * 1}px`,
          left: `${PIXEL_SCALE * 4}px`,
        }}
      />
    ),
    "Ascension Crystal": () => (
      <img
        src={ITEM_DETAILS["Ascension Crystal"].image}
        className="absolute h-auto w-full"
        style={{
          width: `${PIXEL_SCALE * 27}px`,
          bottom: `${PIXEL_SCALE * 1}px`,
          left: `${PIXEL_SCALE * 2}px`,
        }}
      />
    ),
    "Lava Pit": () => (
      <img
        src={ITEM_DETAILS["Lava Pit"].image}
        className="absolute h-auto w-full"
      />
    ),
    "Ancient Tree": () => (
      <img
        src={TREE_VARIANTS(currentBiome, season, "Ancient Tree")}
        className="relative pointer-events-none"
        style={treeStyle("Ancient Tree")}
      />
    ),
    "Sacred Tree": () => (
      <img
        src={TREE_VARIANTS(currentBiome, season, "Sacred Tree")}
        className="relative pointer-events-none"
        style={treeStyle("Sacred Tree")}
      />
    ),
    "Refined Iron Rock": () => (
      <img
        src={ITEM_DETAILS["Refined Iron Rock"].image}
        className="relative pointer-events-none"
        style={{
          width: `${PIXEL_SCALE * 15}px`,
          top: `${PIXEL_SCALE * 3}px`,
          left: `${PIXEL_SCALE * 1}px`,
        }}
      />
    ),
    "Tempered Iron Rock": () => (
      <img
        src={ITEM_DETAILS["Tempered Iron Rock"].image}
        className="relative pointer-events-none"
        style={{
          width: `${PIXEL_SCALE * 15}px`,
          top: `${PIXEL_SCALE * 1}px`,
          left: `${PIXEL_SCALE * 1}px`,
        }}
      />
    ),
    "Pure Gold Rock": () => (
      <img
        src={ITEM_DETAILS["Pure Gold Rock"].image}
        className="relative pointer-events-none"
        style={{
          width: `${PIXEL_SCALE * 15}px`,
          top: `${PIXEL_SCALE * 3}px`,
          left: `${PIXEL_SCALE * 1}px`,
        }}
      />
    ),
    "Prime Gold Rock": () => (
      <img
        src={ITEM_DETAILS["Prime Gold Rock"].image}
        className="relative pointer-events-none"
        style={{
          width: `${PIXEL_SCALE * 15}px`,
          top: `${PIXEL_SCALE * 1}px`,
          left: `${PIXEL_SCALE * 1}px`,
        }}
      />
    ),
  };
};
