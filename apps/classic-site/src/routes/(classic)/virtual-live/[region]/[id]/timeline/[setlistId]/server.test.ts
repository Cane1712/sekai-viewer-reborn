import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { rebornGET, addCostumeThumbnails } = vi.hoisted(() => ({
  rebornGET: vi.fn(),
  addCostumeThumbnails: vi.fn()
}));
vi.mock("#content/routes/virtual-live/[region]/[id]/timeline/[setlistId]/+server.js", () => ({
  GET: rebornGET
}));
vi.mock("#classic/server/virtual-live-costumes.js", () => ({ addCostumeThumbnails }));
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master-api.test"
}));
vi.mock("$app/env/private", () => import("#content/lib/test/page-cache-env.js"));

import { getEdgeCacheHeaders } from "#content/lib/server/page-cache.js";
import { setPageCache } from "#classic/test/page-cache.js";
import { GET } from "./+server";

const timeline = { events: [{ type: "spawn", character3dId: 1, attributes: {} }] };

const get = () =>
  GET({
    params: { region: "jp", id: "1", setlistId: "2" },
    route: { id: "/(classic)/virtual-live/[region]/[id]/timeline/[setlistId]" },
    locals: { pageCacheEligible: true }
  } as unknown as Parameters<typeof GET>[0]);

describe("classic virtual live timeline", () => {
  beforeEach(() => {
    setPageCache("true");
    rebornGET
      .mockReset()
      .mockImplementation(async () =>
        Response.json(timeline, { headers: getEdgeCacheHeaders("catalogue") })
      );
    addCostumeThumbnails.mockReset();
  });
  afterEach(() => {
    setPageCache("");
  });

  it("keeps Reborn's edge headers when the thumbnails were added", async () => {
    addCostumeThumbnails.mockImplementation(async (document: unknown) => document);

    const response = await get();

    expect(rebornGET.mock.calls[0]![0].route.id).toBe(
      "/virtual-live/[region]/[id]/timeline/[setlistId]"
    );
    expect(Object.fromEntries(response.headers)).toMatchObject(getEdgeCacheHeaders("catalogue"));
  });

  it("is not kept at the edge when a thumbnail lookup failed", async () => {
    addCostumeThumbnails.mockImplementation(
      async (document: unknown, _baseUrl: string, _region: string, onIncomplete: () => void) => {
        onIncomplete();
        return document;
      }
    );

    const response = await get();

    expect(await response.json()).toEqual(timeline);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
  });
});
