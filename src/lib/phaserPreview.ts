/**
 * True for the preview deployments built with `--base=/phaser/`, `/phaser2/`
 * or `/v2/` and served at sunflower-land.com/<base> (see
 * docs/phaser-farm-migration/). BASE_URL is baked in at build time, so /play
 * and local dev builds are unaffected.
 */
// Optional chaining: Jest's esbuild shim leaves import.meta as {}.
export const isPhaserPreviewBuild = ["/phaser/", "/phaser2/", "/v2/"].includes(
  import.meta.env?.BASE_URL ?? "",
);

/**
 * The installable app (service worker, manifest, "Install App") belongs to
 * /play. Preview builds share /play's origin and session, so they skip it.
 */
export const isPwaEnabled = !isPhaserPreviewBuild;

/**
 * Pathname used to scope per-deployment localStorage keys (JWTs, wallet
 * sessions, pending transactions). The /phaser preview maps to "/play/" so it
 * shares the logged-in session and pending state with the production client
 * instead of demanding a fresh login.
 */
export const storagePathname = isPhaserPreviewBuild
  ? "/play/"
  : window.location.pathname;
