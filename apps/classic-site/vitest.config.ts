// Unit and component tests of the classic site (`pnpm test:classic`). `$app/*` modules are test
// doubles; `#content/*`, `#tools/*` and `#media-lab/*` are the Reborn apps' sources.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { routeKeyPlugin } from "../../packages/ui-classic/src/vite/classic-build.ts";
import { rebornAliases } from "./vite.config.ts";

const classicPath = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const contentPath = (path: string): string =>
  fileURLToPath(new URL(`../content-site/${path}`, import.meta.url));

export default defineConfig({
  root: classicPath("."),
  plugins: [routeKeyPlugin(), svelte({ prebundleSvelteLibraries: false }), svelteTesting()],
  define: { __CLASSIC_BASE_PATH__: JSON.stringify("/classic") },
  resolve: {
    alias: [
      { find: /^node:module$/, replacement: "module" },
      { find: "$app/paths", replacement: classicPath("./src/lib/test/app-paths.ts") },
      { find: "$app/navigation", replacement: contentPath("src/lib/test/app-navigation.ts") },
      { find: "$app/state", replacement: contentPath("src/lib/test/app-state.ts") },
      { find: /^\$app\/env$/, replacement: contentPath("src/lib/test/app-environment.ts") },
      { find: "$app/env/public", replacement: classicPath("./src/lib/test/public-env.ts") },
      { find: "$app/env/private", replacement: classicPath("./src/lib/test/private-env.ts") },
      { find: /^#classic\//, replacement: `${classicPath("./src/lib")}/` },
      ...rebornAliases
    ],
    conditions: ["browser", "node", "module-sync"]
  },
  ssr: {
    noExternal: [
      "svelte",
      /^svelte\//,
      "@iconify/svelte",
      "@testing-library/svelte",
      "@testing-library/svelte-core"
    ],
    resolve: {
      conditions: ["node", "module-sync"],
      externalConditions: ["node", "module-sync"]
    }
  },
  test: {
    deps: { optimizer: { client: { enabled: false } } },
    server: {
      deps: {
        inline: [
          "svelte",
          "@iconify/svelte",
          "@testing-library/svelte",
          "@testing-library/svelte-core",
          "@iconify-icons/mdi"
        ]
      }
    },
    environment: "jsdom",
    exclude: ["**/node_modules/**", "**/.svelte-kit/**", "**/build/**"],
    include: ["src/**/*.test.ts", "*.test.ts"],
    // SonarCloud reads this report (`pnpm test:coverage`); `.svelte` files are outside its
    // coverage, so only modules are measured.
    coverage: {
      include: ["src/**/*.ts", "src/lib/legacy-viewer/retire-worker.js"],
      exclude: ["src/**/*.test.ts", "src/lib/test/**", "src/**/*.d.ts"],
      reporter: ["lcov", "json-summary"]
    },
    setupFiles: [fileURLToPath(new URL("../../test/setup.js", import.meta.url))]
  }
});
