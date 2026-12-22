import { describe, expect, it, vi } from "vitest";

const loadSupporters = vi.fn();
vi.mock("#lib/server/supporters.js", () => ({ loadSupporters }));

const { GET } = await import("./+server.js");

const call = async () => {
  const headers: Record<string, string> = {};
  const response = (await GET({
    setHeaders: (values: Record<string, string>) => Object.assign(headers, values)
  } as never)) as Response;
  return { body: await response.json(), headers };
};

describe("GET /api/supporters/top", () => {
  it("answers the top level's people, shareable", async () => {
    const miku = { name: "Miku", level: 4, sites: ["Patreon"], avatar: null };
    loadSupporters.mockResolvedValue({ members: [miku, { ...miku, level: 3 }], tips: [] });
    const { body, headers } = await call();
    expect(body).toEqual({ people: [miku] });
    expect(headers["cache-control"]).toBe("public, max-age=600");
  });

  it("answers nobody without a list, for nobody to keep", async () => {
    loadSupporters.mockResolvedValue(null);
    expect(await call()).toEqual({ body: { people: [] }, headers: {} });
  });
});
