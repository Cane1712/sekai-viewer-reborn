import { beforeEach, describe, expect, it, vi } from "vitest";

const loadSupporters = vi.fn();
const loadKofiSupporters = vi.fn();
vi.mock("#lib/server/patreon.js", () => ({ loadSupporters }));
vi.mock("#lib/server/kofi.js", () => ({ loadKofiSupporters }));

const { GET } = await import("./+server.js");

const call = async () => {
  const headers: Record<string, string> = {};
  const response = (await GET({
    setHeaders: (values: Record<string, string>) => Object.assign(headers, values)
  } as never)) as Response;
  return { body: await response.json(), headers };
};

describe("GET /api/supporters/top", () => {
  beforeEach(() => {
    loadSupporters.mockReset();
    loadKofiSupporters.mockReset();
  });

  it("answers the top Patreon tier's names, shareable", async () => {
    loadSupporters.mockResolvedValue([
      { title: "Happy", amountCents: 300, names: ["C"] },
      { title: "Yay", amountCents: 2000, names: ["A"] }
    ]);
    loadKofiSupporters.mockResolvedValue(null);
    const { body, headers } = await call();
    expect(body).toEqual({ title: "Yay", names: ["A"] });
    expect(headers["cache-control"]).toBe("public, max-age=600");
  });

  it("answers null when no one is set up", async () => {
    loadSupporters.mockResolvedValue(null);
    loadKofiSupporters.mockResolvedValue(null);
    expect((await call()).body).toBeNull();
  });
});
