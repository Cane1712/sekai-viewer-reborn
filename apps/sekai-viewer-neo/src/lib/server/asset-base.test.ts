import { describe, expect, it } from "vitest";
import { serverAssetBase } from "./asset-base.js";

describe("serverAssetBase", () => {
  it("takes the first absolute base", () => {
    expect(serverAssetBase(undefined, "/storage")).toBeNull();
    expect(serverAssetBase(" https://a.test ", "https://b.test")).toBe("https://a.test");
    expect(serverAssetBase("", "https://b.test")).toBe("https://b.test");
  });
});
