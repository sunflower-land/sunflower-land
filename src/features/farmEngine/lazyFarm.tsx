import React, { Suspense, lazy, useContext } from "react";
import { useSelector } from "@xstate/react";

import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { hasFeatureAccess } from "lib/flags";
import type * as FarmPhaserModule from "./FarmPhaser";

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

/** `FarmPhaser`, loaded on first use. */
export const FarmPhaser: React.FC<
  React.ComponentProps<typeof FarmPhaserModule.FarmPhaser>
> = (props) => (
  <Suspense fallback={null}>
    <LazyFarmPhaserRoot {...props} />
  </Suspense>
);

// The player's own flag: on a visit `state` is the visited farm's.
const _usePhaser = (state: MachineState) =>
  hasFeatureAccess(
    state.context.visitorState ?? state.context.state,
    "PHASER_FARM",
  );

/**
 * Route fork for the /interior and /level_one floors [Navigation.tsx].
 * Unlike Game.tsx's routes these mount straight under GameWrapper, so the
 * PHASER_FARM check happens here where the machine context is available.
 */
export const PhaserInteriorRoute: React.FC<{
  floor: "interior" | "level_one" | "cave";
  /** The DOM component to fall back to when the flag is off. */
  fallback: React.ReactNode;
}> = ({ floor, fallback }) => {
  const { gameService } = useContext(Context);
  const usePhaser = useSelector(gameService, _usePhaser);
  return usePhaser ? <FarmPhaser surface={floor} /> : <>{fallback}</>;
};
