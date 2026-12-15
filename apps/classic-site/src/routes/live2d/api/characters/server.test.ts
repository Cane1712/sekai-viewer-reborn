import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resolveLive2dCatalogRouteData: vi.fn(),
  resolveLive2dCharacterData: vi.fn(),
  loadLive2dVersionCatalog: vi.fn()
}));

vi.mock("#media-lab/lib/live2d/catalog-route-data.js", () => ({
  resolveLive2dCatalogRouteData: mocks.resolveLive2dCatalogRouteData
}));
vi.mock("#media-lab/lib/server/live2d-characters.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#media-lab/lib/server/live2d-characters.js")>()),
  resolveLive2dCharacterData: mocks.resolveLive2dCharacterData
}));
vi.mock("#classic/server/live2d-version-catalog.js", () => ({
  loadLive2dVersionCatalog: mocks.loadLive2dVersionCatalog
}));

import { GET } from "./+server";

// The loader caches per region, so each case asks for its own.
const request = (region: string) =>
  ({
    fetch: vi.fn(),
    url: new URL(`https://media.test/classic/live2d/api/characters?region=${region}`)
  }) as never;

const model = { id: "01ichika_cloth001", modelBase: "01ichika_cloth001" };

describe("Live2D character groups route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.loadLive2dVersionCatalog.mockResolvedValue(null);
  });

  it("answers a failed catalogue with a failure status that no cache keeps", async () => {
    mocks.resolveLive2dCatalogRouteData.mockResolvedValue({ status: "error" });
    const response = await GET(request("jp"));
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("does not let caches keep names that fell back to ids", async () => {
    mocks.resolveLive2dCatalogRouteData.mockResolvedValue({ status: "ready", models: [model] });
    mocks.resolveLive2dCharacterData.mockRejectedValue(new Error("master API"));
    const response = await GET(request("en"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("lets caches keep a complete answer", async () => {
    mocks.resolveLive2dCatalogRouteData.mockResolvedValue({ status: "ready", models: [model] });
    mocks.resolveLive2dCharacterData.mockResolvedValue({
      characters: [{ id: 1, name: "Ichika" }],
      models: []
    });
    const response = await GET(request("tw"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=300, stale-while-revalidate=3600"
    );
    expect((await response.json()).characters).toEqual([{ id: 1, name: "Ichika" }]);
  });
});
