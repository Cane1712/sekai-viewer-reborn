import { defineConfig } from "vitest/config";

export default defineConfig({
  root: new URL("../..", import.meta.url).pathname,
  test: {
    environment: "node",
    exclude: ["**/node_modules/**", "**/dist/**", "**/build/**"],
    include: ["packages/image-composer/src/**/*.test.ts"],
    coverage: {
      include: ["packages/image-composer/src/**/*.ts"],
      exclude: ["packages/image-composer/src/**/*.test.ts"],
      reportsDirectory: "packages/image-composer/coverage",
      reporter: ["lcov", "text-summary"]
    }
  }
});
