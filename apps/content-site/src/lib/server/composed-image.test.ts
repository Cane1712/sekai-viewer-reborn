// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  createPictureRenderer,
  DEFAULT_MAX_CONCURRENT_READS,
  DEFAULT_MAX_CONCURRENT_RENDERS
} from "@platform/image-composer/server";
import { readPlaceLimit } from "./composed-image.js";

vi.mock("$app/env/private", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  COMPOSED_IMAGE_MAX_CONCURRENT_RENDERS: "6",
  COMPOSED_IMAGE_MAX_CONCURRENT_READS: "0"
}));
vi.mock("@platform/image-composer/server", async (importOriginal) => {
  const original = await importOriginal<typeof import("@platform/image-composer/server")>();
  return { ...original, createPictureRenderer: vi.fn(original.createPictureRenderer) };
});

// Read before the first test: Vitest clears mock calls before each one.
const rendererCalls = [...vi.mocked(createPictureRenderer).mock.calls];

describe("composed image renderer limits", () => {
  it("passes the configured limits to the renderer, the default for an invalid one", () => {
    expect(rendererCalls).toHaveLength(1);
    expect(rendererCalls[0]![0]).toMatchObject({
      maxConcurrentRenders: 6,
      maxConcurrentReads: DEFAULT_MAX_CONCURRENT_READS
    });
  });

  it("reads a positive whole number, else the fallback", () => {
    expect(readPlaceLimit("1", DEFAULT_MAX_CONCURRENT_RENDERS)).toBe(1);
    expect(readPlaceLimit("16", DEFAULT_MAX_CONCURRENT_RENDERS)).toBe(16);
    for (const value of ["", "0", "-2", "2.5", "1e3", "four", " 3", "99999999999999999999"]) {
      expect(readPlaceLimit(value, DEFAULT_MAX_CONCURRENT_RENDERS), value).toBe(
        DEFAULT_MAX_CONCURRENT_RENDERS
      );
    }
  });
});
