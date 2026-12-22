/* global module, require */
/* eslint-disable @typescript-eslint/no-require-imports */
const { createRequire } = require("module");
const tsPlugin = require("@typescript-eslint/eslint-plugin");
const prettierConfig = require("eslint-config-prettier");
const prettierPlugin = require("eslint-plugin-prettier");
const react = require("eslint-plugin-react");
const reactHooks = require("eslint-plugin-react-hooks");
const unusedImports = require("eslint-plugin-unused-imports");

// ESLint's own copies of its recommended rules and its browser globals, so
// neither has to be a dependency of ours.
const eslintRequire = createRequire(require.resolve("eslint"));
const js = eslintRequire("@eslint/js");
const { environments } = eslintRequire("@eslint/eslintrc").Legacy;

module.exports = [
  {
    ignores: [
      // Dotfiles and dot-directories, e.g. the worktrees in .claude/
      "**/.*",
      "**/*.typegen.ts",
      // wasm-bindgen generated output — not hand-written code
      "src/lib/requestToken/wasm/",
    ],
  },
  { linterOptions: { reportUnusedDisableDirectives: "off" } },
  js.configs.recommended,
  react.configs.flat.recommended,
  reactHooks.configs.flat.recommended,
  ...tsPlugin.configs["flat/recommended"],
  prettierConfig,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...environments.get("browser").globals,
        ...environments.get("es2021").globals,
      },
    },
    settings: {
      react: {
        version: "detect",
      },
    },
    plugins: {
      prettier: prettierPlugin,
      "unused-imports": unusedImports,
    },
    rules: {
      ...prettierPlugin.configs.recommended.rules,
      // ESLint 9 dropped the first from its recommended set and relaxed the
      // second for `while (true)`; both stay as strict as they were
      "no-inner-declarations": [
        "error",
        "functions",
        { blockScopedFunctions: "disallow" },
      ],
      "no-constant-condition": ["error", { checkLoops: "all" }],
      "react/jsx-no-literals": "error",
      "no-console": "error",
      "no-unused-vars": "off",
      "unused-imports/no-unused-imports": "error",
      "unused-imports/no-unused-vars": [
        "warn",
        {
          vars: "all",
          varsIgnorePattern: "^_",
          args: "after-used",
          argsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          vars: "all",
          varsIgnorePattern: "^_",
          args: "after-used",
          argsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-expressions": [
        "error",
        { allowShortCircuit: true, allowTernary: true },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "error",
        {
          prefer: "type-imports",
          fixStyle: "inline-type-imports",
          disallowTypeAnnotations: true,
        },
      ],
      "@typescript-eslint/no-import-type-side-effects": "error",
      "prettier/prettier": [
        "error",
        {
          endOfLine: "auto",
        },
      ],
    },
  },
];
