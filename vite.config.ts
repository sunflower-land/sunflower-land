import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import babel from "@rolldown/plugin-babel";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import preload from "vite-plugin-preload";
import mkcert from "vite-plugin-mkcert";

const getPortFromCLI = () => {
  const portIndex = process.argv.findIndex((arg) => arg === "--port");
  if (portIndex !== -1 && process.argv[portIndex + 1]) {
    return Number(process.argv[portIndex + 1]);
  }
  return 3000; // Default port
};

// https://vitejs.dev/config/
/**
 * `--base=/phaser/`, `/phaser2/` or `/v2/` builds a Phaser preview
 * (src/lib/phaserPreview.ts). Previews don't install as an app: they ship no
 * web manifest and never register the service worker.
 */
const PREVIEW_BASES = ["/phaser/", "/phaser2/", "/v2/"];
const isPhaserPreviewBuild = () =>
  process.argv.some(
    (arg, index, args) =>
      PREVIEW_BASES.some((base) => arg === `--base=${base}`) ||
      (arg === "--base" && PREVIEW_BASES.includes(args[index + 1])),
  );

/**
 * Chunks left out of the startup preload.
 * - Locales are loaded on demand (lib/i18n): preloading them would make every
 *   player download all of them again.
 * - wagmi fetches the wallet SDKs itself as soon as the app mounts (it looks
 *   for a wallet to reconnect). Preloading them as well only made them compete
 *   with the farm for bandwidth.
 */
const NOT_PRELOADED = [
  /\/i18n\/dictionaries\/[^/]+\.json$/,
  /\/node_modules\/@metamask\/sdk\//,
  /\/node_modules\/@walletconnect\/ethereum-provider\//,
  /\/node_modules\/@coinbase\/wallet-sdk\//,
  /\/node_modules\/@reown\/appkit\/dist\/esm\/exports\/core\.js$/,
];

export default defineConfig(({ command }) => {
  const port = getPortFromCLI();
  const phaserPreview = isPhaserPreviewBuild();

  return {
    plugins: [
      // The dev server runs the Rust port of React Compiler, which is far
      // faster but still experimental. Builds keep the Babel compiler.
      ...(command === "serve"
        ? [react({ compiler: true })]
        : [
            react(),
            babel({ presets: [reactCompilerPreset()], parallel: true }),
          ]),
      preload({
        shouldPreload: (chunk) =>
          !(
            chunk.type === "chunk" &&
            NOT_PRELOADED.some((id) => id.test(chunk.facadeModuleId ?? ""))
          ),
      }),
      ...(port === 443
        ? [
            mkcert({
              hosts: ["https://127.0.0.1"],
            }),
          ]
        : []),
      VitePWA({
        devOptions: {
          enabled: true,
          type: "module",
          navigateFallback: "offline.html",
        },
        srcDir: "src",
        strategies: "injectManifest",
        includeManifestIcons: false,
        includeAssets: [
          "world/*",
          "pwa/**/*",
          "farms/*",
          "offline/*",
          "offline.html",
        ],
        injectManifest: {
          maximumFileSizeToCacheInBytes: 15000000,
          // wasm: the request-token module must be available offline so the
          // PWA can still initialise sessions.
          globPatterns: ["assets/*.{jpg,mp3,svg,gif,png,webp,wasm}"],
          globIgnores: ["**/*.{js,css,html}"],
        },
        filename: "sw.ts",
        // Previews: no manifest link, no auto-registration (App.tsx also
        // skips useRegisterSW), so the browser never offers to install.
        injectRegister: phaserPreview ? false : undefined,
        manifest: phaserPreview
          ? false
          : {
              name: "Sunflower Land",
              id: "com.sunflower-land",
              description:
                "🧑‍🌾 Install our app for a more seamless farming experience. Enjoy full-screen action, easy access, and exclusive features!",
              short_name: "Sunflower Land",
              start_url:
                process.env.VITE_NETWORK === "mainnet" ? "/play/" : "/",
              theme_color: "#303443",
              display: "standalone",
              background_color: "#0099dc",
              orientation: "portrait",
              icons: [
                {
                  src: "pwa/icons/pwa-64x64.png",
                  sizes: "64x64",
                  type: "image/png",
                  purpose: "any",
                },
                {
                  src: "pwa/icons/pwa-192x192.png",
                  sizes: "192x192",
                  type: "image/png",
                },
                {
                  src: "pwa/icons/pwa-512x512.png",
                  sizes: "512x512",
                  type: "image/png",
                },
                {
                  src: "pwa/icons/pwa-512x512.png",
                  sizes: "512x512",
                  type: "image/png",
                  purpose: "maskable",
                },
              ],
              screenshots: [
                {
                  src: "pwa/screenshots/1.jpg",
                  sizes: "900x1680",
                  type: "image/jpg",
                  form_factor: "narrow",
                },
                {
                  src: "pwa/screenshots/2.jpg",
                  sizes: "900x1680",
                  type: "image/jpg",
                  form_factor: "narrow",
                },
              ],
            },
      }),
    ],
    // Addresses web3 issue
    resolve: {
      tsconfigPaths: true,
      alias: {
        process: "process/browser",
        stream: "stream-browserify",
        zlib: "browserify-zlib",
        util: "util",
        "@mediapipe/face_detection": fileURLToPath(
          new URL("./src/lib/mediapipeFaceDetectionStub.ts", import.meta.url),
        ),
      },
    },
    css: {
      modules: {},
    },
    base: "./",
    build: {
      // Vite 5's default targets. Vite 8's defaults would drop players on
      // older devices, such as iOS 14 to 16.3.
      target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"],
      chunkSizeWarningLimit: 1000,
      assetsDir: "assets",
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [{ name: "phaser", test: /node_modules[\\/]phaser[\\/]/ }],
          },
        },
      },
    },
  };
});
