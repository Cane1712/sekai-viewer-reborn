import { defineConfig } from "vitest/config";

export default defineConfig({
  root: new URL("../..", import.meta.url).pathname,
  test: {
    environment: "node",
    exclude: ["**/node_modules/**", "**/dist/**", "**/build/**"],
    include: ["packages/sekai-domain/src/**/*.test.ts"],
    coverage: {
      include: ["packages/sekai-domain/src/**/*.ts"],
      exclude: ["packages/sekai-domain/src/**/*.test.ts"],
      reportsDirectory: "packages/sekai-domain/coverage",
      reporter: ["lcov", "text-summary"]
    }
  }
});
