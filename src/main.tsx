import React from "react";
import { createRoot } from "react-dom/client";
import { CONFIG } from "lib/config";
import { i18nReady } from "lib/i18n";
import "lib/firebase";
// Global styles for both entry points (the portal never imports App).
import "./styles.css";

const RELOADED_KEY = "app-chunk-reloaded";

/**
 * A chunk that fails to load (a stale tab after a release, a CDN blip) would
 * leave an empty page. Reload once to pick up the current build.
 */
const recoverFromChunkError = (error: unknown) => {
  // eslint-disable-next-line no-console
  console.error("Failed to load the app", error);
  try {
    if (sessionStorage.getItem(RELOADED_KEY)) return;
    sessionStorage.setItem(RELOADED_KEY, "1");
  } catch {
    return;
  }
  location.reload();
};

// The app is imported only once the player's language has loaded: many
// modules call `translate()` at import time, and would otherwise keep English
// strings. The chunks are modulepreloaded from index.html, so this adds no
// extra round trip.
i18nReady
  .then(async () => {
    const root = createRoot(document.getElementById("root")!);

    // TODO - tree shaking to minimise bundle size
    if (CONFIG.PORTAL_APP) {
      const { PortalApp } = await import("features/portal/PortalApp");
      root.render(
        // <React.StrictMode>
        <PortalApp />,
        // </React.StrictMode>,
      );
    } else {
      // Main Game
      const { App } = await import("./App");
      root.render(
        // <React.StrictMode>
        <App />,
        // </React.StrictMode>,
      );
    }

    // Loaded fine: allow one recovery reload again later in this session.
    try {
      sessionStorage.removeItem(RELOADED_KEY);
    } catch {
      // Ignore.
    }
  })
  .catch(recoverFromChunkError);
