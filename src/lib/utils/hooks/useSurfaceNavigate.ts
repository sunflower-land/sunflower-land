import { createContext, useContext } from "react";
import { useNavigate, type NavigateOptions } from "react-router";

/** A route change from one farm surface (farm, home, barn...) to another. */
export type SurfaceNavigate = (to: string, options?: NavigateOptions) => void;

/**
 * The canvas farm provides its own surface navigation, which dissolves the
 * room out before the route changes [farmEngine bridge.navigateTo]. Shared
 * HUD widgets hop through it so every way out of a room looks the same.
 */
export const SurfaceNavigateContext = createContext<
  SurfaceNavigate | undefined
>(undefined);

/** The surface's own navigation when it has one, else react-router's. */
export function useSurfaceNavigate(): SurfaceNavigate {
  const navigate = useNavigate();
  const surfaceNavigate = useContext(SurfaceNavigateContext);
  return surfaceNavigate ?? navigate;
}
