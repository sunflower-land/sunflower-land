import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig, lazyPlugins } from "vite-plus";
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
    fmt: {
      printWidth: 80,
      sortPackageJson: false,
      ignorePatterns: [
        "public/erc1155/*.json",
        "public/erc1155/images/.manifest.json",
        "public/wearables/*.json",
        // Tiled exports
        "src/assets/map/*.json",
      ],
    },
    lint: {
      plugins: ["oxc", "typescript", "unicorn", "react"],
      jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
      categories: { correctness: "error" },
      options: { typeAware: true, typeCheck: true },
      ignorePatterns: [
        "**/*.{js,mjs}", // standalone Node scripts
        "**/*.typegen.ts",
        // wasm-bindgen generated output — not hand-written code
        "src/lib/requestToken/wasm/",
      ],
      rules: {
        "vite-plus/prefer-vite-plus-imports": "error",

        // Project rules
        "no-console": "error",
        "react/jsx-no-literals": "error",
        "no-constant-condition": ["error", { checkLoops: "all" }],
        "no-unused-vars": "warn",
        "no-unused-expressions": [
          "error",
          { allowShortCircuit: true, allowTernary: true },
        ],
        "typescript/no-explicit-any": "warn",
        "typescript/consistent-type-imports": [
          "error",
          {
            prefer: "type-imports",
            fixStyle: "inline-type-imports",
            disallowTypeAnnotations: true,
          },
        ],
        "typescript/no-import-type-side-effects": "error",
        "react/rules-of-hooks": "error",
        "react/exhaustive-deps": "warn",

        // Recommended by ESLint and typescript-eslint, but outside Oxlint's
        // default "correctness" category
        "no-array-constructor": "error",
        "no-case-declarations": "error",
        "no-empty": "error",
        "no-fallthrough": "error",
        "no-inner-declarations": "error",
        "no-prototype-builtins": "error",
        "no-regex-spaces": "error",
        "no-var": "error",
        "prefer-const": "error",
        "prefer-rest-params": "error",
        "prefer-spread": "error",
        "react/display-name": "error",
        "react/jsx-no-comment-textnodes": "error",
        "react/jsx-no-target-blank": "error",
        "react/no-unescaped-entities": "error",
        "react/no-unknown-property": "error",
        "typescript/ban-ts-comment": "error",
        "typescript/no-empty-object-type": "error",
        "typescript/no-namespace": "error",
        "typescript/no-require-imports": "error",
        "typescript/no-unnecessary-type-constraint": "error",
        "typescript/no-unsafe-function-type": "error",

        // "correctness" rules that existing code still breaks. Remove a line
        // once its warnings are fixed.
        "no-constant-binary-expression": "warn",
        "no-eval": "warn",
        "no-setter-return": "warn",
        "no-unreachable": "warn",
        "no-unused-private-class-members": "warn",
        "no-useless-rename": "warn",
        "oxc/const-comparisons": "warn",
        "oxc/erasing-op": "warn",
        "oxc/only-used-in-recursion": "warn",
        "typescript/no-base-to-string": "warn",
        "typescript/no-duplicate-type-constituents": "warn",
        "typescript/no-floating-promises": "warn",
        "typescript/no-meaningless-void-operator": "warn",
        "typescript/no-misused-spread": "warn",
        "typescript/no-redundant-type-constituents": "warn",
        "typescript/no-useless-default-assignment": "warn",
        "typescript/no-useless-empty-export": "warn",
        "typescript/require-array-sort-compare": "warn",
        "typescript/restrict-template-expressions": "warn",
        "typescript/unbound-method": "warn",
        "unicorn/no-empty-file": "warn",
        "unicorn/no-new-array": "warn",
        "unicorn/no-useless-fallback-in-spread": "warn",
        "unicorn/no-useless-spread": "warn",
      },
      // React Compiler rules are errors. These files broke them before Oxlint,
      // which is stricter than the ESLint plugin was, so there they only warn.
      // Remove a file once it is fixed; do not add new ones.
      overrides: [
        {
          files: [
            "src/features/farmEngine/FarmPhaser.tsx",
            "src/features/island/hud/components/bumpkinProfile/BumpkinProfile.tsx",
            "src/features/island/hud/components/deposit/DepositFlower.tsx",
            "src/features/social/Feed.tsx",
            "src/features/social/components/FollowerFeed.tsx",
          ],
          rules: { "react/immutability": "warn" },
        },
        {
          files: [
            "src/features/island/buildings/components/building/market/SeasonalSeeds.tsx",
          ],
          rules: { "react/preserve-manual-memoization": "warn" },
        },
        {
          files: [
            "src/features/auth/components/Twitter/Twitter.tsx",
            "src/features/economyDashboard/EconomyDashboard.tsx",
            "src/features/game/expansion/components/temperateSeason/DateCard.tsx",
            "src/features/game/expansion/components/temperateSeason/GameCalendar.tsx",
            "src/features/island/buildings/components/building/craftingBox/components/CraftTab.tsx",
            "src/features/island/collectibles/components/ManekiNeko.tsx",
            "src/features/island/hud/Transaction.tsx",
            "src/features/island/hud/components/bumpkinProfile/BumpkinProfile.tsx",
            "src/features/island/hud/components/codex/pages/ChoreBoard.tsx",
            "src/features/island/hud/components/streamCountdown/StreamCountdown.tsx",
            "src/features/marketplace/components/Tradeable.tsx",
            "src/features/retentionDashboard/RetentionDashboard.tsx",
            "src/features/retreat/components/auctioneer/AuctionDetails.tsx",
            "src/features/world/ui/VIPGift.tsx",
            "src/features/world/ui/beach/Digby.tsx",
            "src/features/world/ui/beach/treasure_shop/TreasureShopBuy.tsx",
            "src/features/world/ui/chests/BudBox.tsx",
            "src/features/world/ui/chests/PirateChest.tsx",
            "src/features/world/ui/factionShop/components/ItemDetail.tsx",
            "src/features/world/ui/factions/FactionPetPanel.tsx",
            "src/features/world/ui/factions/JoinFaction.tsx",
            "src/features/world/ui/npcs/Rocketman.tsx",
            "src/features/world/ui/player/PlayerGift.tsx",
            "src/features/world/ui/portals/AprilFools.tsx",
            "src/features/world/ui/portals/ChaacsTemple.tsx",
            "src/features/world/ui/portals/ChickenRescue.tsx",
            "src/features/world/ui/portals/ChristmasPortal.tsx",
            "src/features/world/ui/portals/Colors2026.tsx",
            "src/features/world/ui/portals/CropsAndChickens.tsx",
            "src/features/world/ui/portals/EasterEggstravaganza.tsx",
            "src/features/world/ui/portals/FestivalOfColors.tsx",
            "src/features/world/ui/portals/FestivalOfColors2025.tsx",
            "src/features/world/ui/portals/FruitDash.tsx",
            "src/features/world/ui/portals/Halloween.tsx",
            "src/features/world/ui/portals/Halloween2026.tsx",
            "src/features/world/ui/portals/HolidayPuzzles2025.tsx",
            "src/features/world/ui/portals/Memory.tsx",
            "src/features/world/ui/portals/MineWhack.tsx",
          ],
          rules: { "react/purity": "warn" },
        },
        {
          files: [
            "src/features/game/expansion/components/resources/crimstone/Crimstone.tsx",
            "src/features/game/expansion/components/resources/gold/Gold.tsx",
            "src/features/game/expansion/components/resources/iron/Iron.tsx",
            "src/features/game/expansion/components/resources/stone/Stone.tsx",
            "src/features/game/expansion/components/resources/sunstone/Sunstone.tsx",
            "src/features/game/expansion/components/resources/tree/Tree.tsx",
            "src/features/island/fruit/FruitPatch.tsx",
            "src/features/social/Feed.tsx",
            "src/features/social/components/FollowList.tsx",
            "src/lib/utils/hooks/useDeepEffect.ts",
          ],
          rules: { "react/refs": "warn" },
        },
        {
          files: [
            "src/components/ui/CountLabel.tsx",
            "src/features/game/expansion/components/potions/Experiment.tsx",
            "src/features/game/expansion/components/potions/Intro.tsx",
            "src/features/game/expansion/components/resources/beehive/Beehive.tsx",
            "src/features/interior/components/ImportHomeWidget.tsx",
            "src/features/island/buildings/components/building/workBench/components/ToolBatchBuyModal.tsx",
            "src/features/island/common/InfoPopover.tsx",
            "src/features/island/hud/LandscapingHud.tsx",
            "src/features/island/hud/components/SavedLayoutsModal.tsx",
            "src/features/island/hud/components/settings-menu/general-settings/InstallAppModal.tsx",
            "src/features/marketplace/components/TradeableInfo.tsx",
            "src/features/marketplace/lib/marketplaceFavorites.ts",
            "src/features/minigame/MinigameDashboard.tsx",
            "src/features/playerEconomyEditor/components/EconomySiteFilesUpload.tsx",
            "src/features/playerEconomyEditor/tabs/DataTab.tsx",
            "src/features/social/Feed.tsx",
            "src/features/social/PlayerModal.tsx",
            "src/features/social/components/FollowerFeed.tsx",
            "src/features/social/components/SearchBar.tsx",
            "src/features/world/Phaser.tsx",
            "src/features/world/ui/WorldIntroduction.tsx",
            "src/features/world/ui/eventmegastore/eventmegastore_components/ItemDetail.tsx",
            "src/features/world/ui/npcs/Mayor.tsx",
            "src/lib/utils/hooks/useImagePreload.ts",
          ],
          rules: { "react/set-state-in-effect": "warn" },
        },
        {
          files: [
            "src/features/world/ui/WorldIntroduction.tsx",
            "src/features/world/ui/npcs/Mayor.tsx",
          ],
          rules: { "react/use-memo": "warn" },
        },
      ],
    },
    staged: { "*": "vp check --fix" },
    test: {
      environment: "jsdom",
      setupFiles: ["./test/setup.ts"],
      exclude: [...configDefaults.exclude, ".claude/**"],
      // Sharing modules between test files is about 8x faster than reloading
      // the game for each one. Files that mock modules, or need a module in its
      // just-loaded state, are named *.isolated.test.ts and get their own.
      projects: [
        {
          extends: true,
          test: {
            name: "shared",
            isolate: false,
            exclude: ["**/*.isolated.test.ts"],
          },
        },
        {
          extends: true,
          test: { name: "isolated", include: ["**/*.isolated.test.ts"] },
        },
      ],
    },
    plugins: lazyPlugins(() => [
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
    ]),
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
