import { describe, expect, it } from "vitest";
import { readClassicAppDir, readClassicBasePath } from "./classic-build.js";

describe("CLASSIC_BASE_PATH", () => {
  it("defaults to /classic and allows an empty value for an own host", () => {
    expect(readClassicBasePath(undefined)).toBe("/classic");
    expect(readClassicBasePath("")).toBe("");
    expect(readClassicBasePath(" / ")).toBe("");
  });

  it("drops a trailing slash and rejects values SvelteKit would refuse", () => {
    expect(readClassicBasePath("/old/classic/")).toBe("/old/classic");
    expect(() => readClassicBasePath("classic")).toThrow();
    expect(() => readClassicBasePath("/a b")).toThrow();
  });
});

describe("CLASSIC_APP_DIR", () => {
  it("defaults to _app and accepts one folder name", () => {
    expect(readClassicAppDir(undefined)).toBe("_app");
    expect(readClassicAppDir("_classic")).toBe("_classic");
    expect(() => readClassicAppDir("a/b")).toThrow();
  });
});
