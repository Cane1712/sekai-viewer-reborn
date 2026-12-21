import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env/private", () => ({
  SEKAI_MASTER_API_BASE_URL: "https://master.test/api/v1"
}));

const loaders = vi.hoisted(() => ({ loadCompareEvents: vi.fn() }));
vi.mock("#lib/server/loaders/ranking-compare.js", () => loaders);

import { GET } from "./+server.js";

const call = async (query: string, region = "jp") => {
  const headers: Record<string, string> = {};
  const response = await GET({
    params: { region },
    url: new URL(`https://neo.test/api/ranking/${region}/events?${query}`),
    fetch: vi.fn(),
    setHeaders: (values: Record<string, string>) => Object.assign(headers, values)
  } as unknown as Parameters<typeof GET>[0]);
  return { response, headers };
};

const status = async (query: string): Promise<number> =>
  call(query).then(
    () => 200,
    (caught: { status?: number }) => caught.status ?? 0
  );

describe("GET /api/ranking/[region]/events", () => {
  beforeEach(() => {
    loaders.loadCompareEvents.mockResolvedValue([{ id: 3, name: "C" }]);
  });

  it("answers the asked events, shareable for a while", async () => {
    const { response, headers } = await call("ids=3,4");
    expect(await response.json()).toEqual({ events: [{ id: 3, name: "C" }] });
    expect(headers["cache-control"]).toContain("public");
    expect(loaders.loadCompareEvents.mock.calls[0]?.[2]).toEqual({ ids: [3, 4] });
  });

  it("reads events like one, or a trimmed name search", async () => {
    await call("like=12");
    await call("q=%20Leo%20");
    expect(loaders.loadCompareEvents.mock.calls.map((args) => args[2])).toEqual([
      { like: 12 },
      { q: "Leo" }
    ]);
  });

  it("refuses bad queries", async () => {
    expect(await status("ids=1,x")).toBe(400);
    expect(await status("ids=1,2,3,4,5")).toBe(400);
    expect(await status("like=-1")).toBe(400);
    expect(await status("q=%20")).toBe(400);
    expect(await status("")).toBe(400);
  });
});
