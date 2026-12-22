import { type ComponentType, lazy } from "react";

const RELOADED_KEY = "page-chunk-reloaded";

/**
 * Loads a page's chunk. If the download fails (a stale tab after a release, a
 * CDN blip), reloads once to pick up the current build: the URL already points
 * at the page, so the player lands on it.
 *
 * The flag is separate from the one in main.tsx, which clears as soon as the
 * app loads. Sharing it would reload forever on a page that keeps failing.
 */
export const loadPage = async <T>(
  load: () => Promise<T>,
  reload: () => void = () => location.reload(),
): Promise<T> => {
  try {
    const page = await load();
    try {
      sessionStorage.removeItem(RELOADED_KEY);
    } catch {
      // Ignore.
    }
    return page;
  } catch (error) {
    try {
      if (sessionStorage.getItem(RELOADED_KEY)) throw error;
      sessionStorage.setItem(RELOADED_KEY, "1");
    } catch {
      throw error;
    }
    // eslint-disable-next-line no-console
    console.error("Failed to load the page", error);
    reload();
    // Stay pending, so the error screen doesn't flash before the reload.
    return new Promise<T>(() => undefined);
  }
};

/** `React.lazy` for a route, with the recovery above. */
export const lazyPage = <T extends ComponentType<any>>(
  load: () => Promise<{ default: T }>,
) => lazy(() => loadPage(load));
