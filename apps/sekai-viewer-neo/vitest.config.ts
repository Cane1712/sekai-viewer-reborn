import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { defineConfig } from "vitest/config";
import { createSvelteKitEnvironmentAliases } from "../../test/vitest-env-aliases.mjs";

const libPath = new URL("./src/lib", import.meta.url).pathname;
const testModule = (name: string): string =>
  new URL(`./src/lib/test/${name}`, import.meta.url).pathname;

export default defineConfig({
  plugins: [svelte({ prebundleSvelteLibraries: false }), svelteTesting()],
  resolve: {
    alias: [
      { find: /^#lib\//, replacement: `${libPath}/` },
      { find: /^\$app\/state$/, replacement: testModule("app-state.ts") },
      { find: /^\$app\/navigation$/, replacement: testModule("app-navigation.ts") },
      { find: /^\$app\/server$/, replacement: testModule("app-server.ts") },
      { find: /^\$app\/paths$/, replacement: testModule("app-paths.ts") },
      ...createSvelteKitEnvironmentAliases(import.meta.url, { includeAppEnvironment: true })
    ],
    conditions: ["browser", "node", "module-sync"]
  },
  ssr: {
    noExternal: ["svelte", /^svelte\//, "@testing-library/svelte", "@testing-library/svelte-core"],
    resolve: {
      conditions: ["node", "module-sync"],
      externalConditions: ["node", "module-sync"]
    }
  },
  test: {
    server: {
      deps: {
        inline: ["svelte", "@testing-library/svelte", "@testing-library/svelte-core"]
      }
    },
    environment: "node",
    exclude: ["**/node_modules/**", "**/.svelte-kit/**", "**/dist/**", "**/build/**"],
    include: ["src/**/*.test.ts"],
    coverage: {
      reporter: ["lcov"],
      reportsDirectory: "coverage"
    }
  }
});
