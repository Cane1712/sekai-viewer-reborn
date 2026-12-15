import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rebornLoad: vi.fn(),
  getCardsRegionsByIdAvailability: vi.fn()
}));
vi.mock("#reborn-routes/card/[region]/[id]/+page.server.js", () => ({ load: mocks.rebornLoad }));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getCardsRegionsByIdAvailability: mocks.getCardsRegionsByIdAvailability
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://api.test" }));
vi.mock("#lib/server/mission-characters.js", () => ({
  fetchMissionCharacterOptions: async () => []
}));
vi.mock("#classic/server/strapi-comments.js", () => ({ loadComments: async () => [] }));
vi.mock("#classic/server/card-art-probe.js", () => ({
  probeCardGalleryArt: async () => null,
  probeTrimmedCardArt: async () => null
}));
vi.mock("#classic/server/card-detail-extras.js", () => ({
  fetchCardDetailExtras: async () => null
}));

import { load } from "./+page.server";

type LoadEvent = Parameters<typeof load>[0];

const eventFor = (id: string): LoadEvent =>
  ({
    params: { region: "jp", id },
    url: new URL(`http://localhost/classic/card/jp/${id}`),
    route: { id: "/(classic)/card/[region]/[id]" },
    locals: {}
  }) as unknown as LoadEvent;

const rebornData = (card: unknown, error: string | null = null) => ({
  cardId: "21",
  region: "jp",
  cardPayload: Promise.resolve({ card, debugCardJson: null, error })
});

beforeEach(() => {
  vi.resetAllMocks();
});

describe("classic card detail load", () => {
  it("rejects a non-canonical id before any request", async () => {
    await expect(load(eventFor("0180"))).rejects.toMatchObject({ status: 404 });
    expect(mocks.rebornLoad).not.toHaveBeenCalled();
    expect(mocks.getCardsRegionsByIdAvailability).not.toHaveBeenCalled();
  });

  it("keeps a card Reborn's load read even when availability names no region", async () => {
    mocks.rebornLoad.mockResolvedValue(rebornData({ id: 21, assetBundleName: null }));
    mocks.getCardsRegionsByIdAvailability.mockResolvedValue({ data: { availableRegions: [] } });
    await expect(load(eventFor("21"))).resolves.toMatchObject({ cardId: "21" });
  });

  it("keeps the page when the card could not be read", async () => {
    mocks.rebornLoad.mockResolvedValue(rebornData(null, "failedToLoadCardData"));
    mocks.getCardsRegionsByIdAvailability.mockResolvedValue({ data: { availableRegions: [] } });
    await expect(load(eventFor("21"))).resolves.toMatchObject({ cardId: "21" });
  });

  it("answers 404 for a card no region has", async () => {
    mocks.rebornLoad.mockResolvedValue(rebornData(null));
    mocks.getCardsRegionsByIdAvailability.mockResolvedValue({ data: { availableRegions: [] } });
    await expect(load(eventFor("21"))).rejects.toMatchObject({ status: 404 });
  });
});
