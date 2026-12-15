import { describe, expect, it } from "vitest";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { regionSwitchLocation } from "./region-switch-target";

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
