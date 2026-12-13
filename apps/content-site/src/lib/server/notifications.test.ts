import { afterEach, describe, expect, it, vi } from "vitest";

const config = vi.hoisted(() => ({
  getSekaiApiBaseUrl: vi.fn()
}));

vi.mock("#lib/server/config.js", () => config);

import { loadGlobalNotices } from "./notifications";

const createResponse = (body: unknown, ok = true): Response =>
  ({
    ok,
    json: vi.fn().mockResolvedValue(body)
  }) as unknown as Response;

describe("loadGlobalNotices", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("fails without fetching when the base URL is not configured", async () => {
    config.getSekaiApiBaseUrl.mockImplementation(() => {
      throw new Error("Missing required environment variable: SEKAI_API_BASE_URL");
    });

    const fetcher = vi.fn();
    await expect(loadGlobalNotices(fetcher)).resolves.toEqual({ notices: [], failed: true });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fetches the notifications feed and normalizes valid entries", async () => {
    config.getSekaiApiBaseUrl.mockReturnValue("https://api.example.test");
    const fetcher = vi.fn().mockResolvedValue(
      createResponse({
        status: "success",
        data: [
          { id: "n1", version: 1, severity: "info", title: "Hello", message: "World" },
          { id: "broken" }
        ]
      })
    );

    await expect(loadGlobalNotices(fetcher)).resolves.toEqual({
      notices: [{ id: "n1", version: 1, severity: "info", title: "Hello", message: "World" }],
      failed: false
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.example.test/notifications",
      expect.objectContaining({
        headers: { accept: "application/json" }
      })
    );
  });

  it("fails on a non-OK response", async () => {
    config.getSekaiApiBaseUrl.mockReturnValue("https://api.example.test");
    const fetcher = vi.fn().mockResolvedValue(createResponse(null, false));

    await expect(loadGlobalNotices(fetcher)).resolves.toEqual({ notices: [], failed: true });
  });

  it("fails when the request rejects", async () => {
    config.getSekaiApiBaseUrl.mockReturnValue("https://api.example.test");
    const fetcher = vi.fn().mockRejectedValue(new Error("network down"));

    await expect(loadGlobalNotices(fetcher)).resolves.toEqual({ notices: [], failed: true });
  });

  it("fails for an invalid envelope", async () => {
    config.getSekaiApiBaseUrl.mockReturnValue("https://api.example.test");
    const fetcher = vi.fn().mockResolvedValue(createResponse({ status: "fail", data: [] }));

    await expect(loadGlobalNotices(fetcher)).resolves.toEqual({ notices: [], failed: true });
  });

  it("reads an empty feed as a success", async () => {
    config.getSekaiApiBaseUrl.mockReturnValue("https://api.example.test");
    const fetcher = vi.fn().mockResolvedValue(createResponse({ status: "success", data: [] }));

    await expect(loadGlobalNotices(fetcher)).resolves.toEqual({ notices: [], failed: false });
  });
});
