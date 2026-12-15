import { isRedirect } from "@sveltejs/kit";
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
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master-api.test"
}));

import { load } from "./+page.server";

type Load = (event: { url: URL }) => Promise<unknown>;

const redirectOf = async (search: string) => {
  try {
    await (load as unknown as Load)({
      url: new URL(`https://classic.test/region-switch${search}`)
    });
  } catch (error: unknown) {
    if (isRedirect(error)) return { status: error.status, location: error.location };
    throw error;
  }
  throw new Error("load did not redirect");
};

describe("/region-switch", () => {
  afterEach(() => {
    sdk.getCardsRegionsByIdAvailability.mockReset();
  });

  it("sends a card the new region has to the same card there", async () => {
    sdk.getCardsRegionsByIdAvailability.mockResolvedValue({ data: ["jp", "en"] });
    await expect(redirectOf("?region=en&to=/classic/card/jp/4")).resolves.toEqual({
      status: 307,
      location: "/classic/card/en/4"
    });
    expect(sdk.getCardsRegionsByIdAvailability).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { id: "4" }
    });
  });

  it("sends a card the new region lacks to that region's card list", async () => {
    sdk.getCardsRegionsByIdAvailability.mockResolvedValue({ data: ["jp"] });
    await expect(redirectOf("?region=en&to=/card/jp/4")).resolves.toEqual({
      status: 307,
      location: "/classic/cards/en"
    });
  });

  it("sends a visitor without a target home", async () => {
    await expect(redirectOf("?region=en")).resolves.toEqual({
      status: 307,
      location: "/classic/"
    });
  });
});
