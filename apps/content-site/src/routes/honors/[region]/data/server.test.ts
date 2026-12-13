import { afterEach, describe, expect, it, vi } from "vitest";

const { fetchHonorListPage } = vi.hoisted(() => ({ fetchHonorListPage: vi.fn() }));
vi.mock("#lib/server/honor-list.js", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  fetchHonorListPage
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://master-api.test" }));
vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));

import { setPageCache } from "#lib/test/page-cache-env.js";
import { GET } from "./+server";

const callGet = (locals: App.Locals) =>
  GET({
    params: { region: "jp" },
    url: new URL("https://example.test/honors/jp/data?page=2"),
    route: { id: "/honors/[region]/data" },
    locals
  } as unknown as Parameters<typeof GET>[0]);

const honorPage = (availableHonorTypes: string[]) => ({
  items: [{ id: 1 }],
  bondsItems: [],
  availableHonorTypes,
  pagination: { page: 2, pageSize: 20, hasNext: false, total: null, totalPages: null }
});

afterEach(() => {
  setPageCache("");
});

describe("honor list data endpoint", () => {
  it("lets the edge keep a page with the type filter", async () => {
    setPageCache("true");
    fetchHonorListPage.mockResolvedValue(honorPage(["event", "bonds"]));

    const response = await callGet({ pageCacheEligible: true });

    expect(fetchHonorListPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      2,
      expect.objectContaining({ honorType: null })
    );
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(
      "max-age=300, stale-while-revalidate=604800"
    );
  });

  it("keeps a page whose type filter failed to load out of the cache", async () => {
    setPageCache("true");
    fetchHonorListPage.mockResolvedValue(honorPage(["bonds"]));
    const locals: App.Locals = { pageCacheEligible: true };

    const response = await callGet(locals);

    expect(locals.pageCache).toBe("skip");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("answers a failed page with an error and no cache header", async () => {
    fetchHonorListPage.mockRejectedValue(new Error("down"));

    const response = await callGet({});

    expect(response.status).toBe(500);
    expect(response.headers.has("cache-control")).toBe(false);
  });
});
