import { describe, expect, it, vi } from "vitest";
import { getMusicAssetServer, getMusicJacketAssetURL } from "./index";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "/storage" }));

const jacketFor = (availableRegions: readonly string[] | null | undefined): string =>
  getMusicJacketAssetURL("jacket_s_001", getMusicAssetServer("en", availableRegions));

describe("getMusicAssetServer", () => {
  it("loads a song that JP holds from the JP bucket on another region", () => {
    expect(jacketFor(["en", "jp"])).toBe(
      "/storage/sekai-jp-assets/music/jacket/jacket_s_001/jacket_s_001.webp"
    );
  });

  it("loads a region-exclusive song from the current region's bucket", () => {
    expect(jacketFor(["en", "kr"])).toBe(
      "/storage/sekai-en-assets/music/jacket/jacket_s_001/jacket_s_001.webp"
    );
  });

  it.each([[[]], [null], [undefined]])(
    "uses the current region when availability is unknown (%j)",
    (availableRegions) => {
      expect(getMusicAssetServer("en", availableRegions)).toBe("en");
    }
  );
});
