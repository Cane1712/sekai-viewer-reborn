import { describe, expect, it } from "vitest";
import { urlRegion } from "./url-region.js";

const at = (path: string) => urlRegion(new URL(path, "https://neo.test"));

describe("urlRegion", () => {
  it("reads the region in the path", () => {
    expect(at("/card/jp/1200")).toBe("jp");
    expect(at("/event/tw/150")).toBe("tw");
    expect(at("/mysekai/fixture/kr/3")).toBe("kr");
  });

  it("falls back to ?region=", () => {
    expect(at("/library?cat=cards&region=en")).toBe("en");
  });

  it("is null when the URL names no region", () => {
    expect(at("/")).toBeNull();
    expect(at("/library?region=xx")).toBeNull();
    expect(at("/jp")).toBeNull();
  });
});
