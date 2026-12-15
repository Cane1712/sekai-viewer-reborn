// Unit and component tests of the classic skin (`pnpm test:classic` from the app folder).
// `$app/*` modules are test doubles; `#classic` is the classic folder and `#lib` Reborn's.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { routeKeyPlugin } from "../../../packages/ui-classic/src/vite/classic-build.ts";

const classicPath = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const appPath = (path: string): string => fileURLToPath(new URL(`../${path}`, import.meta.url));

export default defineConfig({
  root: classicPath("."),
  plugins: [routeKeyPlugin(), svelte({ prebundleSvelteLibraries: false }), svelteTesting()],
  define: {
    __CLASSIC_BASE_PATH__: JSON.stringify("/classic"),
    __CLASSIC_APP_DIR__: JSON.stringify("_app")
  },
  resolve: {
    alias: [
      { find: /^node:module$/, replacement: "module" },
      { find: "$app/paths", replacement: classicPath("./src/lib/test/app-paths.ts") },
      { find: "$app/navigation", replacement: appPath("src/lib/test/app-navigation.ts") },
      { find: "$app/state", replacement: appPath("src/lib/test/app-state.ts") },
      { find: /^\$app\/env$/, replacement: appPath("src/lib/test/app-environment.ts") },
      { find: "$app/env/public", replacement: classicPath("./src/lib/test/public-env.ts") },
      { find: "$app/env/private", replacement: classicPath("./src/lib/test/private-env.ts") },
      { find: /^#classic\//, replacement: `${classicPath("./src/lib")}/` },
      { find: /^#lib\//, replacement: `${appPath("src/lib")}/` },
      { find: /^#reborn-routes\//, replacement: `${appPath("src/routes")}/` }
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
    setupFiles: [fileURLToPath(new URL("../../../test/setup.js", import.meta.url))]
  }
});
