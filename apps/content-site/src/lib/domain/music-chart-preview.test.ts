import { describe, expect, it } from "vitest";
import { getMusicChartPreviewRegion } from "./music-chart-preview.js";

describe("getMusicChartPreviewRegion", () => {
  it("uses JP for a song that is not region-exclusive", () => {
    expect(getMusicChartPreviewRegion("en", false)).toBe("jp");
    expect(getMusicChartPreviewRegion("jp", false)).toBe("jp");
  });

  it("uses the current region for a region-exclusive song", () => {
    expect(getMusicChartPreviewRegion("tw", true)).toBe("tw");
  });

  it("uses the current region while exclusivity is unknown or its lookup failed", () => {
    expect(getMusicChartPreviewRegion("kr", null)).toBe("kr");
  });
});
