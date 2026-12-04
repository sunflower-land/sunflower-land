/**
 * True for the preview deployment built with `--base=/phaser/` (or `/phaser2/`) and served at
 * sunflower-land.com/phaser/ (see docs/phaser-farm-migration/). BASE_URL is
 * baked in at build time, so /play and local dev builds are unaffected.
 */
// Optional chaining: Jest's esbuild shim leaves import.meta as {}.
export const isPhaserPreviewBuild = ["/phaser/", "/phaser2/"].includes(
  import.meta.env?.BASE_URL ?? "",
);

/**
 * Pathname used to scope per-deployment localStorage keys (JWTs, wallet
 * sessions, pending transactions). The /phaser preview maps to "/play/" so it
 * shares the logged-in session and pending state with the production client
 * instead of demanding a fresh login.
 */
export const storagePathname = isPhaserPreviewBuild
  ? "/play/"
  : window.location.pathname;
