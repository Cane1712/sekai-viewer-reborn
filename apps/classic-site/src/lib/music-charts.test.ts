import { describe, expect, it, vi } from "vitest";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "/storage" }));

import { getMusicChartFolder, getMusicChartURL } from "./music-charts";

describe("music chart location", () => {
  it("uses the jp folder for every song JP has", () => {
    expect(getMusicChartFolder("jp", null)).toBe("jp");
    expect(getMusicChartFolder("en", false, ["jp", "en"])).toBe("jp");
    expect(getMusicChartFolder("tw", null)).toBe("jp");
    expect(getMusicChartFolder("kr", null, ["jp", "kr"])).toBe("jp");
  });

  it("uses the region's folder for a song only that region has", () => {
    expect(getMusicChartFolder("en", true)).toBe("en");
    expect(getMusicChartFolder("cn", null, ["cn"])).toBe("cn");
    expect(getMusicChartFolder("tw", true, ["tw"])).toBe("tw");
  });

  it("builds bucket paths with a four-digit id and the lower-case difficulty", () => {
    const url = getMusicChartURL("jp", 1, "APPEND", "svg");
    expect(url).toMatch(/sekai-music-charts\/jp\/0001\/append\.svg$/);
    expect(getMusicChartURL("kr", "10001", "master", "png")).toMatch(/kr\/10001\/master\.png$/);
  });
});
