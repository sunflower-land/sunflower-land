import React from "react";
import { createRoot } from "react-dom/client";
import { CONFIG } from "lib/config";
import { i18nReady } from "lib/i18n";
import "lib/firebase";

// The app is imported only once the player's language has loaded: many
// modules call `translate()` at import time, and would otherwise keep English
// strings. The chunks are modulepreloaded from index.html, so this adds no
// extra round trip.
i18nReady.then(async () => {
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
});
