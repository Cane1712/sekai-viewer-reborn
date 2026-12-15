import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rebornLoad: vi.fn(),
  getCardsRegionsByIdAvailability: vi.fn(),
  fetchMissionCharacterOptions: vi.fn(),
  probeCardGalleryArt: vi.fn(),
  probeTrimmedCardArt: vi.fn(),
  fetchCardDetailExtras: vi.fn()
}));
vi.mock("#content/routes/card/[region]/[id]/+page.server.js", () => ({ load: mocks.rebornLoad }));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getCardsRegionsByIdAvailability: mocks.getCardsRegionsByIdAvailability
}));
vi.mock("#content/lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://api.test" }));
vi.mock("#content/lib/server/mission-characters.js", () => ({
  fetchMissionCharacterOptions: mocks.fetchMissionCharacterOptions
}));
vi.mock("#classic/server/card-art-probe.js", () => ({
  probeCardGalleryArt: mocks.probeCardGalleryArt,
  probeTrimmedCardArt: mocks.probeTrimmedCardArt
}));
vi.mock("#classic/server/card-detail-extras.js", () => ({
  fetchCardDetailExtras: mocks.fetchCardDetailExtras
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
  mocks.fetchMissionCharacterOptions.mockResolvedValue([]);
  mocks.probeCardGalleryArt.mockResolvedValue(null);
  mocks.probeTrimmedCardArt.mockResolvedValue(null);
  mocks.fetchCardDetailExtras.mockResolvedValue(null);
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

/** The load's streamed fields (its declared result may be void). */
type StreamedData = Record<"trimmedArt" | "galleryArt" | "extras" | "characters", Promise<unknown>>;
const loadStreams = async (id: string): Promise<StreamedData> =>
  (await load(eventFor(id))) as StreamedData;

describe("classic card detail streamed extras", () => {
  const card = (patch: Record<string, unknown> = {}) => ({
    id: "21",
    assetBundleName: "res021_no001",
    rarityType: "rarity_4",
    initialSpecialTrainingStatus: null,
    ...patch
  });

  beforeEach(() => {
    mocks.getCardsRegionsByIdAvailability.mockResolvedValue({
      data: { availableRegions: ["jp"] }
    });
  });

  it("streams the art probes, the characters and the extras of the card", async () => {
    const detail = card();
    mocks.rebornLoad.mockResolvedValue(rebornData(detail));
    mocks.probeTrimmedCardArt.mockResolvedValue({ normal: true, trained: false });
    mocks.probeCardGalleryArt.mockResolvedValue(["cutout:0"]);
    mocks.fetchCardDetailExtras.mockResolvedValue({ maxCharacterRank: 160 });
    mocks.fetchMissionCharacterOptions.mockResolvedValue([{ id: 21 }]);

    const data = await loadStreams("21");
    await expect(data.trimmedArt).resolves.toEqual({ normal: true, trained: false });
    await expect(data.galleryArt).resolves.toEqual(["cutout:0"]);
    await expect(data.extras).resolves.toEqual({ maxCharacterRank: 160 });
    await expect(data.characters).resolves.toEqual([{ id: 21 }]);
    expect(mocks.probeTrimmedCardArt).toHaveBeenCalledWith("res021_no001");
    expect(mocks.probeCardGalleryArt).toHaveBeenCalledWith("res021_no001", [false, true]);
    expect(mocks.fetchCardDetailExtras).toHaveBeenCalledWith({
      baseUrl: "https://api.test",
      region: "jp",
      card: detail
    });
  });

  it("probes only the trained art of a card trained from the start", async () => {
    mocks.rebornLoad.mockResolvedValue(rebornData(card({ initialSpecialTrainingStatus: "done" })));
    const data = await loadStreams("21");
    await data.galleryArt;
    expect(mocks.probeCardGalleryArt).toHaveBeenCalledWith("res021_no001", [true]);
  });

  it("probes only the normal art of a card that cannot be trained", async () => {
    mocks.rebornLoad.mockResolvedValue(rebornData(card({ rarityType: "rarity_2" })));
    const data = await loadStreams("21");
    await data.galleryArt;
    expect(mocks.probeCardGalleryArt).toHaveBeenCalledWith("res021_no001", [false]);
  });

  it("probes no art for a card without an asset bundle", async () => {
    mocks.rebornLoad.mockResolvedValue(rebornData(card({ assetBundleName: null })));
    const data = await loadStreams("21");
    await expect(data.trimmedArt).resolves.toBeNull();
    await expect(data.galleryArt).resolves.toBeNull();
    expect(mocks.probeTrimmedCardArt).not.toHaveBeenCalled();
    expect(mocks.probeCardGalleryArt).not.toHaveBeenCalled();
  });

  it("streams no art or extras for a card that could not be read", async () => {
    mocks.rebornLoad.mockResolvedValue({
      cardId: "21",
      region: "jp",
      cardPayload: Promise.reject(new Error("down"))
    });
    const data = await loadStreams("21");
    await expect(data.trimmedArt).resolves.toBeNull();
    await expect(data.galleryArt).resolves.toBeNull();
    await expect(data.extras).resolves.toBeNull();
    expect(mocks.probeTrimmedCardArt).not.toHaveBeenCalled();
    expect(mocks.fetchCardDetailExtras).not.toHaveBeenCalled();
  });

  it("streams null or an empty list when an extra fails", async () => {
    mocks.rebornLoad.mockResolvedValue(rebornData(card()));
    mocks.probeTrimmedCardArt.mockRejectedValue(new Error("down"));
    mocks.probeCardGalleryArt.mockRejectedValue(new Error("down"));
    mocks.fetchCardDetailExtras.mockRejectedValue(new Error("down"));
    mocks.fetchMissionCharacterOptions.mockRejectedValue(new Error("down"));

    const data = await loadStreams("21");
    await expect(data.trimmedArt).resolves.toBeNull();
    await expect(data.galleryArt).resolves.toBeNull();
    await expect(data.extras).resolves.toBeNull();
    await expect(data.characters).resolves.toEqual([]);
  });

  it("keeps the page when the availability cannot be read", async () => {
    mocks.rebornLoad.mockResolvedValue(rebornData(null));
    mocks.getCardsRegionsByIdAvailability.mockResolvedValue({ error: { message: "down" } });
    await expect(load(eventFor("21"))).resolves.toMatchObject({ cardId: "21" });
    mocks.getCardsRegionsByIdAvailability.mockRejectedValue(new Error("down"));
    await expect(load(eventFor("21"))).resolves.toMatchObject({ cardId: "21" });
  });

  it("keeps the page when no region has the card and its payload fails", async () => {
    mocks.getCardsRegionsByIdAvailability.mockResolvedValue({ data: { availableRegions: [] } });
    mocks.rebornLoad.mockResolvedValue({
      cardId: "21",
      region: "jp",
      cardPayload: Promise.reject(new Error("down"))
    });
    await expect(load(eventFor("21"))).resolves.toMatchObject({ cardId: "21" });
  });
});
