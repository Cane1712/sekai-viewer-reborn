import { cleanup, render } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupportedRegion } from "#lib/domain/regions.js";
import VirtualLiveAdditionalData from "./VirtualLiveAdditionalData.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test" }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderScreenMv = (musicAssetRegion: SupportedRegion | null | undefined) =>
  render(VirtualLiveAdditionalData, {
    group: null,
    screenMv: {
      musicId: 5,
      musicVocalType: null,
      caption: null,
      characterIds: [],
      musicTitle: "Song",
      musicAssetBundleName: "jacket_s_005",
      musicAssetRegion
    },
    pamphlet: null,
    ticket: null,
    region: "en",
    title: "Additional data",
    groupTitle: "Group",
    screenMvTitle: "Screen MV",
    pamphletTitle: "Pamphlet",
    ticketTitle: "Ticket",
    periodLabel: "{start} - {end}",
    musicFallbackLabel: "Song {id}",
    musicJacketAltSuffix: "jacket",
    imageUnavailableLabel: "Image unavailable",
    characterLabel: "Character",
    formatDate: String,
    formatTicketType: String
  });

describe("VirtualLiveAdditionalData", () => {
  it.each([
    ["jp", "sekai-jp-assets"],
    ["en", "sekai-en-assets"],
    [null, "sekai-en-assets"],
    [undefined, "sekai-en-assets"]
  ] as const)(
    "loads the screen MV jacket for the asset region %j from %s",
    (musicAssetRegion, bucket) => {
      vi.stubGlobal("IntersectionObserver", undefined);
      const { container } = renderScreenMv(musicAssetRegion);

      expect(container.querySelector("img")?.getAttribute("src")).toBe(
        `https://assets.example.test/${bucket}/music/jacket/jacket_s_005/jacket_s_005.webp`
      );
    }
  );
});
