import { type ComponentType, lazy } from "react";

const reloadedKey = (name: string) => `page-chunk-reloaded:${name}`;

/** Long enough for a normal reload to replace the page first. */
const RELOAD_TIMEOUT_MS = 10_000;

/**
 * Loads a page's chunk. If the download fails (a stale tab after a release, a
 * CDN blip), reloads once to pick up the current build: the URL already points
 * at the page, so the player lands on it.
 *
 * Each page has its own flag. World loads before the pages inside it, so with
 * a shared flag it would re-arm the reload of a page that keeps failing, and
 * the tab would reload forever. The flag in main.tsx can't be shared either, as
 * it clears whenever the app loads.
 */
export const loadPage = async <T>(
  name: string,
  load: () => Promise<T>,
  reload: () => void = () => location.reload(),
): Promise<T> => {
  const key = reloadedKey(name);
  const { hash } = location;

  try {
    const page = await load();
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Ignore.
    }
    return page;
  } catch (error) {
    // The player has moved on: don't reload the page they are on now.
    if (location.hash !== hash) throw error;

    try {
      if (sessionStorage.getItem(key)) throw error;
      sessionStorage.setItem(key, "1");
    } catch {
      throw error;
    }
    // eslint-disable-next-line no-console
    console.error("Failed to load the page", error);
    reload();
    // Wait, so the error screen doesn't flash before the reload. Still here
    // after that means the player cancelled it at the unsaved changes prompt.
    await new Promise((resolve) => setTimeout(resolve, RELOAD_TIMEOUT_MS));
    throw error;
  }
};

/** `React.lazy` for a route, with the recovery above. `name` must be unique to the page. */
export const lazyPage = <T extends ComponentType<any>>(
  name: string,
  load: () => Promise<{ default: T }>,
) => lazy(() => loadPage(name, load));
