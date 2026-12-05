import Decimal from "decimal.js-light";
import type { GameState } from "../types/game";

import {
  applyLandLayout,
  LAYOUT_EXPANSIONS,
  type LandLayout,
} from "./landLayouts";
import { REAL_FARM_LAYOUTS, isRealFarmLayout } from "./fixtures/realFarms";

/**
 * Dev-harness overrides for the Phaser-farm parity matrix
 * (docs/phaser-farm-migration): localStorage keys set by the DevPanel (or a
 * Playwright runner) swap island type/biome, season, and expansion count on
 * the offline farm without touching the fixture itself.
 *
 * DEV builds only: landDataStatic.ts calls this behind `import.meta.env.DEV`,
 * so production bundles drop this module and the captured real-farm
 * fixtures with it, and no player pays for it at boot.
 */
export function applyPhaserDevOverrides(farm: GameState): GameState {
  try {
    if (typeof localStorage === "undefined") return farm;
    const island = localStorage.getItem("phaserFarm.dev.island");
    const biome = localStorage.getItem("phaserFarm.dev.biome");
    const season = localStorage.getItem("phaserFarm.dev.season");
    const expansions = localStorage.getItem("phaserFarm.dev.expansions");
    const stress = localStorage.getItem("phaserFarm.dev.stress");
    const weather = localStorage.getItem("phaserFarm.dev.weather");
    const gifs = localStorage.getItem("phaserFarm.dev.gifs");
    // Default to the iSPANK capture — the richest everyday testing target.
    // "fixture" is the explicit opt-out back to the hand-authored fixture.
    const stored = localStorage.getItem("phaserFarm.dev.layout");
    const layout = stored === "fixture" ? null : (stored ?? "ispank");
    if (
      !island &&
      !biome &&
      !season &&
      !expansions &&
      !stress &&
      !weather &&
      !gifs &&
      !layout
    )
      return farm;

    // A layout preset repositions the fixture into non-overlapping bands and
    // carries its own land size (see landLayouts.ts). The real-farm presets
    // are different: they swap in whole captured accounts [fixtures/].
    if (isRealFarmLayout(layout)) farm = REAL_FARM_LAYOUTS[layout]();
    else if (layout) farm = applyLandLayout(farm, layout as LandLayout);

    // Stress egg: carpet the land with ready Sunflowers to tap like crazy
    // (pair with expansions=42; StressBumpkins adds the crowd). Capped at 99
    // plots — the most a level-4 well can water [getSupportedPlots]; beyond
    // that plots render dry and clicks open the nonFertilePlot modal.
    let crops = farm.crops;
    let waterWell = farm.waterWell;
    let buildings = farm.buildings;
    if (stress || layout === "stress") {
      crops = {};
      let index = 0;
      for (let x = -5; x <= 5; x++) {
        for (let y = -8; y <= 0; y++) {
          crops[`stress-${index++}`] = {
            createdAt: 0,
            x,
            y,
            crop: { name: "Sunflower", plantedAt: 0 },
          };
        }
      }
      waterWell = { ...farm.waterWell, level: 4 };
      if (!farm.buildings["Water Well"]?.some((w) => !!w.coordinates)) {
        buildings = {
          ...farm.buildings,
          "Water Well": [
            {
              id: "stress-well",
              createdAt: 0,
              readyAt: 0,
              coordinates: { x: 7, y: -8 },
            },
          ],
        };
      }
    }

    // Animated-art harness: place every GIF-backed collectible in a grid so
    // the converted spritesheets can be eyeballed in one screen
    // [scripts/gif-to-spritesheet.js].
    let collectibles = farm.collectibles;
    if (gifs) {
      // Real ITEM_DETAILS names whose art is a GIF (resolved from images.ts).
      const ANIMATED = [
        "Potato Statue",
        "Goblin Crown",
        "Woody the Beaver",
        "Apprentice Beaver",
        "Foreman Beaver",
        "Tunnel Mole",
        "Rocky the Mole",
        "Pablo The Bunny",
        "Victoria Sisters",
        "Cabbage Boy",
        "Cabbage Girl",
        "Wood Nymph Wendy",
        "Peeled Potato",
        "Christmas Snow Globe",
        "Lady Bug",
        "Black Bearry",
        "Maneki Neko",
        "Heart of Davy Jones",
        "Lab Grown Carrot",
        "Lab Grown Pumpkin",
        "Lab Grown Radish",
        "Sapo Docuras",
        "Sapo Travessuras",
        "Reveling Lemon",
        "Tomato Clown",
        "Tomato Bombard",
        "Spring Blossom Banner",
      ];
      collectibles = { ...farm.collectibles };
      ANIMATED.forEach((name, index) => {
        collectibles[name as keyof typeof collectibles] = [
          {
            id: `gif-${index}`,
            createdAt: Date.now(),
            readyAt: 0,
            coordinates: {
              x: -8 + (index % 8) * 2,
              y: 10 - Math.floor(index / 8) * 2,
            },
          },
        ];
      });
    }

    return {
      ...farm,
      crops,
      waterWell,
      buildings,
      collectibles,
      // Weather harness: tsunami destroys the oldest half of the plots
      // (weather-plot art + affected modal).
      ...(weather
        ? {
            calendar: {
              ...farm.calendar,
              tsunami: { startedAt: Date.now(), triggeredAt: Date.now() },
            },
          }
        : {}),
      island: {
        ...farm.island,
        ...(island ? { type: island as GameState["island"]["type"] } : {}),
        ...(biome ? { biome: biome as GameState["island"]["biome"] } : {}),
      },
      ...(season
        ? {
            season: {
              ...farm.season,
              season: season as GameState["season"]["season"],
            },
          }
        : {}),
      ...(expansions || stress || (layout && !isRealFarmLayout(layout))
        ? {
            inventory: {
              ...farm.inventory,
              "Basic Land": new Decimal(
                Number(
                  expansions ??
                    (layout && LAYOUT_EXPANSIONS[layout as LandLayout]) ??
                    42,
                ),
              ),
              ...(stress || layout === "stress"
                ? { "Sunflower Seed": new Decimal(10000) }
                : {}),
            },
          }
        : {}),
    };
  } catch {
    return farm;
  }
}
