import React, { Suspense, lazy } from "react";

import { isPhaserFarm } from "lib/farmRenderer";
import type * as FarmPhaserModule from "./FarmPhaser";
import { BootCover } from "./overlay/BootCover";

/**
 * The app's only way into the farm engine. `phaser` and the engine sit behind
 * this dynamic import, so the React farm's boot doesn't download or parse
 * them (nor the engine's sounds, which register when their module loads).
 */
let engine: Promise<typeof FarmPhaserModule> | undefined;
export const preloadFarmPhaser = () => (engine ??= import("./FarmPhaser"));

const LazyFarmPhaserRoot = lazy(() =>
  preloadFarmPhaser().then((module) => ({ default: module.FarmPhaser })),
);

/**
 * `FarmPhaser`, loaded on first use. Until the chunk arrives the boot cover
 * holds the screen (FarmLoading then keeps it up until the scene is ready):
 * with no fallback the bare page flashed white between the loading screen and
 * the farm.
 */
export const FarmPhaser: React.FC<
  React.ComponentProps<typeof FarmPhaserModule.FarmPhaser>
> = (props) => (
  <Suspense fallback={<BootCover />}>
    <LazyFarmPhaserRoot {...props} />
  </Suspense>
);

/**
 * Route fork for the /interior, /level_one and /cave floors [Navigation.tsx]:
 * the Phaser surface, or the DOM component when the player picked the React
 * farm [lib/farmRenderer].
 */
export const PhaserInteriorRoute: React.FC<{
  floor: "interior" | "level_one" | "cave";
  /** The DOM component for the React farm. */
  fallback: React.ReactNode;
}> = ({ floor, fallback }) =>
  isPhaserFarm ? <FarmPhaser surface={floor} /> : <>{fallback}</>;
