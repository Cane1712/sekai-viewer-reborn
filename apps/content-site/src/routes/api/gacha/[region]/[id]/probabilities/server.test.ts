import { afterEach, describe, expect, it, vi } from "vitest";

const { loadGachaProbabilityPayload } = vi.hoisted(() => ({
  loadGachaProbabilityPayload: vi.fn()
}));
vi.mock("#lib/server/gacha-probability.js", () => ({ loadGachaProbabilityPayload }));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://master-api.test" }));
vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));

import { setPageCache } from "#lib/test/page-cache-env.js";
import { GET } from "./+server";

const callGet = (locals: App.Locals) =>
  GET({
    params: { region: "jp", id: "700" },
    route: { id: "/api/gacha/[region]/[id]/probabilities" },
    url: new URL("https://example.test/api/gacha/jp/700/probabilities"),
    locals
  } as unknown as Parameters<typeof GET>[0]);

const payload = (diagnostic: string) => ({ cards: [{ cardId: "1", diagnostic }] });

afterEach(() => {
  setPageCache("");
});

describe("gacha probabilities endpoint", () => {
  it("keeps the browser cache header with the switch off", async () => {
    loadGachaProbabilityPayload.mockResolvedValue(payload("none"));

    const response = await callGet({ pageCacheEligible: false });

    expect(response.headers.get("cache-control")).toBe("private, max-age=300");
    await expect(response.json()).resolves.toEqual(payload("none"));
  });

  it("lets the edge keep complete probabilities with the switch on", async () => {
    setPageCache("true");
    loadGachaProbabilityPayload.mockResolvedValue(payload("none"));

    const response = await callGet({ pageCacheEligible: true });

    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(
      "max-age=60, stale-while-revalidate=3600"
    );
  });

  it("keeps probabilities with missing card details out of the cache", async () => {
    setPageCache("true");
    loadGachaProbabilityPayload.mockImplementation(
      async ({ onIncomplete }: { onIncomplete: () => void }) => {
        onIncomplete();
        return payload("missing-card-rarity");
      }
    );
    const locals: App.Locals = { pageCacheEligible: true };

    const response = await callGet(locals);

    expect(locals.pageCache).toBe("skip");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
