import { useNavigate, type NavigateOptions } from "react-router";

/** A route change from one farm surface (farm, home, barn...) to another. */
export type SurfaceNavigate = (to: string, options?: NavigateOptions) => void;

/**
 * The canvas farm registers its own surface navigation while it is mounted,
 * which dissolves the room out before the route changes [farmEngine
 * bridge.navigateTo]. Shared HUD widgets hop through it so every way out of
 * a room looks the same.
 */
let surfaceNavigate: SurfaceNavigate | undefined;

/** Register the mounted surface's navigation; returns the unregister. */
export function registerSurfaceNavigate(navigate: SurfaceNavigate) {
  surfaceNavigate = navigate;
  return () => {
    if (surfaceNavigate === navigate) surfaceNavigate = undefined;
  };
}

/** The surface's own navigation when one is mounted, else react-router's. */
export function useSurfaceNavigate(): SurfaceNavigate {
  const navigate = useNavigate();
  return (to, options) => (surfaceNavigate ?? navigate)(to, options);
}
