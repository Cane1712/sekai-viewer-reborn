import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ fetchEventBoostCards: vi.fn() }));

vi.mock("#classic/server/event-detail-extras.js", () => ({
  fetchEventBoostCards: mocks.fetchEventBoostCards
}));
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master.test"
}));

import { GET } from "./+server";

const request = (search = "") =>
  ({
    params: { region: "jp", id: "21" },
    url: new URL(`https://content.test/classic/event/jp/21/boost-cards${search}`)
  }) as never;

describe("classic event boost cards route", () => {
  beforeEach(() => vi.resetAllMocks());

  it("passes the visitor's spoiler setting and caches a complete list", async () => {
    mocks.fetchEventBoostCards.mockResolvedValue({ status: "ok", cards: [] });
    const response = await GET(request("?spoiler=true"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    expect(await response.json()).toEqual([]);
    expect(mocks.fetchEventBoostCards).toHaveBeenCalledWith("https://master.test", "jp", 21, true);

    await GET(request());
    expect(mocks.fetchEventBoostCards).toHaveBeenLastCalledWith(
      "https://master.test",
      "jp",
      21,
      false
    );
  });

  it("does not cache a missing event or an unavailable source", async () => {
    mocks.fetchEventBoostCards.mockResolvedValueOnce({ status: "missing" });
    const missing = await GET(request());
    expect(missing.status).toBe(404);
    expect(missing.headers.get("cache-control")).toBe("private, no-store");

    mocks.fetchEventBoostCards.mockResolvedValueOnce({ status: "unavailable" });
    const unavailable = await GET(request());
    expect(unavailable.status).toBe(503);
    expect(unavailable.headers.get("cache-control")).toBe("private, no-store");

    mocks.fetchEventBoostCards.mockRejectedValueOnce(new Error("down"));
    const failed = await GET(request());
    expect(failed.status).toBe(502);
    expect(failed.headers.get("cache-control")).toBe("private, no-store");
  });
});
