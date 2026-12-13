import { afterEach, describe, expect, it, vi } from "vitest";

const { getEventsByRegionByIdRewards } = vi.hoisted(() => ({
  getEventsByRegionByIdRewards: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({ getEventsByRegionByIdRewards }));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://master-api.test" }));
vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));

import { setPageCache } from "#lib/test/page-cache-env.js";
import { GET } from "./+server";

const callGet = (id = "120") =>
  GET({
    params: { region: "jp", id },
    route: { id: "/event/[region]/[id]/rewards" },
    url: new URL(`https://example.test/event/jp/${id}/rewards`),
    locals: { pageCacheEligible: true }
  } as unknown as Parameters<typeof GET>[0]);

afterEach(() => {
  setPageCache("");
});

describe("event rewards endpoint", () => {
  it("keeps the browser cache header with the switch off", async () => {
    getEventsByRegionByIdRewards.mockResolvedValue({ data: { rankings: [] } });

    const response = await callGet();

    expect(response.headers.get("content-type")).toBe("application/json");
    expect(response.headers.get("cache-control")).toBe("private, max-age=300");
    await expect(response.text()).resolves.toBe('{"rankings":[]}');
  });

  it("sends the live edge headers with the switch on", async () => {
    setPageCache("true");
    getEventsByRegionByIdRewards.mockResolvedValue({ data: { rankings: [] } });

    const response = await callGet();

    expect(response.headers.get("cache-control")).toBe("public, max-age=0");
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(
      "max-age=60, stale-while-revalidate=3600"
    );
  });

  it("answers a failed lookup with an error, which is never cached", async () => {
    setPageCache("true");
    getEventsByRegionByIdRewards.mockResolvedValue({ error: { message: "missing" } });

    await expect(callGet()).rejects.toMatchObject({ status: 404 });
  });
});
