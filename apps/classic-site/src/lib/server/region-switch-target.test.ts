import { afterEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  getCardsRegionsByIdAvailability: vi.fn(),
  getMusicsRegionsByIdAvailability: vi.fn(),
  getEventsRegionsByIdAvailability: vi.fn(),
  getGachasRegionsByIdAvailability: vi.fn(),
  getVirtualLivesRegionsByIdAvailability: vi.fn(),
  getGameCharactersRegionsByIdAvailability: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => sdk);

import type { SupportedRegion } from "#content/lib/domain/regions.js";
import {
  fetchItemRegions,
  isSameSitePath,
  regionSwitchLocation,
  toLocalPath
} from "./region-switch-target";

const query = (value: string): URLSearchParams => new URLSearchParams(value);
const regions = (answer: SupportedRegion[] | null) => async (): Promise<SupportedRegion[] | null> =>
  answer;

describe("regionSwitchLocation", () => {
  for (const basePath of ["", "/classic"]) {
    describe(`with base path "${basePath}"`, () => {
      const home = basePath === "" ? "/" : `${basePath}/`;

      it("never sends the visitor to another host", async () => {
        for (const to of [
          "/x/..//example.invalid/path",
          "/x/../%2F/example.invalid",
          "//example.invalid/path",
          "/\\example.invalid",
          `${basePath}//example.invalid/path`,
          "https://example.invalid/"
        ]) {
          const location = await regionSwitchLocation(
            query(`region=en&to=${encodeURIComponent(to)}`),
            regions(null),
            basePath
          );
          expect(location.startsWith("//"), `${to} -> ${location}`).toBe(false);
          expect(new URL(location, "http://site.test").host).toBe("site.test");
        }
      });

      it("sends an unsafe target home", async () => {
        await expect(
          regionSwitchLocation(
            query(`region=en&to=${encodeURIComponent("/x/..//example.invalid/path")}`),
            regions(null),
            basePath
          )
        ).resolves.toBe(home);
      });

      it("swaps the region of a page and keeps its query", async () => {
        await expect(
          regionSwitchLocation(
            query(`region=en&to=${encodeURIComponent(`${basePath}/music/jp/21?spoiler=true`)}`),
            regions(["jp", "en"]),
            basePath
          )
        ).resolves.toBe(`${basePath}/music/en/21?spoiler=true`);
      });

      it("keeps spoiler mode when the item falls back to its list", async () => {
        await expect(
          regionSwitchLocation(
            query(`region=en&to=${encodeURIComponent("/music/jp/21?spoiler=true&x=1")}`),
            regions(["jp"]),
            basePath
          )
        ).resolves.toBe(`${basePath}/musics/en?spoiler=true`);
        await expect(
          regionSwitchLocation(
            query(`region=en&to=${encodeURIComponent("/music/jp/21?x=1")}`),
            regions(["jp"]),
            basePath
          )
        ).resolves.toBe(`${basePath}/musics/en`);
      });
    });
  }
});

describe("regionSwitchLocation without a supported region", () => {
  it("keeps the page as it is when the region is missing or unknown", async () => {
    const lookup = vi.fn(regions(["jp"]));
    await expect(
      regionSwitchLocation(query(`to=${encodeURIComponent("/music/jp/21?x=1")}`), lookup, "")
    ).resolves.toBe("/music/jp/21?x=1");
    await expect(
      regionSwitchLocation(query(`region=xx&to=${encodeURIComponent("/music/jp/21")}`), lookup, "")
    ).resolves.toBe("/music/jp/21");
    expect(lookup).not.toHaveBeenCalled();
  });

  it("sends the visitor home without a target", async () => {
    await expect(regionSwitchLocation(query("region=en"), regions(null), "/classic")).resolves.toBe(
      "/classic/"
    );
  });

  it("leaves a page outside the region routes alone", async () => {
    await expect(
      regionSwitchLocation(
        query(`region=en&to=${encodeURIComponent("/settings?a=1")}`),
        regions(null),
        ""
      )
    ).resolves.toBe("/settings?a=1");
  });

  it("keeps an item whose regions are unknown, and a list page without an item", async () => {
    await expect(
      regionSwitchLocation(
        query(`region=en&to=${encodeURIComponent("/card/jp/4")}`),
        regions(null),
        ""
      )
    ).resolves.toBe("/card/en/4");
    await expect(
      regionSwitchLocation(
        query(`region=en&to=${encodeURIComponent("/cards/jp")}`),
        regions(["jp"]),
        ""
      )
    ).resolves.toBe("/cards/en");
  });
});

describe("same-site paths", () => {
  it("accept a root-relative path", () => {
    expect(isSameSitePath("/music/jp/21?x=1")).toBe(true);
  });

  it("refuse control characters, backslashes and relative paths", () => {
    expect(isSameSitePath("/music\n/jp")).toBe(false);
    expect(isSameSitePath("/music\u007F")).toBe(false);
    expect(isSameSitePath("/music\\jp")).toBe(false);
    expect(isSameSitePath("music/jp")).toBe(false);
  });

  it("are normalised, and empty or protocol-relative values refused", () => {
    expect(toLocalPath("/a/../music/jp")?.pathname).toBe("/music/jp");
    expect(toLocalPath(null)).toBeNull();
    expect(toLocalPath("")).toBeNull();
    expect(toLocalPath("//example.invalid")).toBeNull();
  });
});

describe("fetchItemRegions", () => {
  afterEach(() => {
    for (const request of Object.values(sdk)) request.mockReset();
  });

  it("asks the master API which regions serve the item", async () => {
    sdk.getCardsRegionsByIdAvailability.mockResolvedValue({
      data: { availability: { jp: true, en: { available: true }, tw: false } }
    });
    await expect(fetchItemRegions("https://api.test", "/card", "4")).resolves.toEqual(["jp", "en"]);
    expect(sdk.getCardsRegionsByIdAvailability).toHaveBeenCalledWith({
      baseUrl: "https://api.test",
      path: { id: "4" }
    });
  });

  it("does not know the regions of a route the API cannot answer for", async () => {
    await expect(fetchItemRegions("https://api.test", "/costume", "4")).resolves.toBeNull();
  });

  it("does not know the regions when the API answers an error", async () => {
    sdk.getMusicsRegionsByIdAvailability.mockResolvedValue({ error: { status: 404 } });
    await expect(fetchItemRegions("https://api.test", "/music", "21")).resolves.toBeNull();
  });

  it("does not know the regions when the request fails", async () => {
    sdk.getEventsRegionsByIdAvailability.mockRejectedValue(new Error("offline"));
    await expect(fetchItemRegions("https://api.test", "/event", "150")).resolves.toBeNull();
  });
});
