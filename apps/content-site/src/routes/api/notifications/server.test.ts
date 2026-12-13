import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGlobalNotices as fetchSharedNotices } from "@platform/ui-shell/global-notices";

const { loadGlobalNotices } = vi.hoisted(() => ({ loadGlobalNotices: vi.fn() }));
vi.mock("#lib/server/notifications.js", () => ({ loadGlobalNotices }));

const privateEnv = vi.hoisted(() => ({ PAGE_CACHE: "true" }));
vi.mock("$app/env/private", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get PAGE_CACHE() {
    return privateEnv.PAGE_CACHE;
  }
}));

import { GET } from "./+server";

type GetEvent = Parameters<typeof GET>[0];

afterEach(() => {
  vi.clearAllMocks();
  privateEnv.PAGE_CACHE = "true";
});

const notice = {
  id: "maintenance",
  version: 1,
  severity: "info" as const,
  title: "Watch",
  message: "Here"
};

describe("GET /api/notifications", () => {
  it("answers the notices in the sekai-api envelope, kept by the edge for a minute", async () => {
    loadGlobalNotices.mockResolvedValueOnce({ notices: [notice], failed: false });
    const fetch = vi.fn();

    const response = await GET({ fetch } as unknown as GetEvent);

    expect(loadGlobalNotices).toHaveBeenCalledWith(fetch);
    expect(response.headers.get("cache-control")).toBe("public, max-age=0");
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(
      "max-age=60, stale-while-revalidate=300"
    );
    expect(response.headers.has("vary")).toBe(false);
    await expect(response.json()).resolves.toEqual({ status: "success", data: [notice] });
  });

  it("answers an empty list nobody keeps when the upstream feed fails", async () => {
    loadGlobalNotices.mockResolvedValueOnce({ notices: [], failed: true });

    const response = await GET({ fetch: vi.fn() } as unknown as GetEvent);

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
    await expect(response.json()).resolves.toEqual({ status: "success", data: [] });
  });

  it("is never kept while the switch is off", async () => {
    privateEnv.PAGE_CACHE = "";
    loadGlobalNotices.mockResolvedValueOnce({ notices: [notice], failed: false });

    const response = await GET({ fetch: vi.fn() } as unknown as GetEvent);

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
  });

  it("is read back by the browser through the shared notices client", async () => {
    loadGlobalNotices.mockResolvedValueOnce({ notices: [notice], failed: false });
    const response = await GET({ fetch: vi.fn() } as unknown as GetEvent);
    const browserFetch = vi.fn(async () => response);

    await expect(fetchSharedNotices("/api", browserFetch)).resolves.toEqual([notice]);
    expect(browserFetch).toHaveBeenCalledWith("/api/notifications", expect.any(Object));
  });
});
