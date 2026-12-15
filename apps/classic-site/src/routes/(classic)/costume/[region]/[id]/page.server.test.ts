import { beforeEach, describe, expect, it, vi } from "vitest";

const { rebornLoad, fetchCostumeOutfitDetail } = vi.hoisted(() => ({
  rebornLoad: vi.fn(),
  fetchCostumeOutfitDetail: vi.fn()
}));
vi.mock("#content/routes/costume/[region]/[id]/+page.server.js", () => ({ load: rebornLoad }));
vi.mock("#content/lib/server/costumes.js", () => ({ fetchCostumeOutfitDetail }));
vi.mock("#content/lib/server/config.js", () => ({ getMasterApiBaseUrl: () => "https://api.test" }));

import { load } from "./+page.server";

type LoadEvent = Parameters<typeof load>[0];

const eventFor = (region: string, id: string): LoadEvent =>
  ({
    params: { region, id },
    url: new URL(`http://localhost/classic/costume/${region}/${id}`),
    route: { id: "/(classic)/costume/[region]/[id]" }
  }) as unknown as LoadEvent;

const rebornData = (region: string, status: "ready" | "notFound" | "error") => ({
  region,
  id: "7",
  payload: Promise.resolve(
    status === "ready" ? { status, item: { id: 7, name: "Outfit" } } : { status, item: null }
  ),
  characters: Promise.resolve([])
});

beforeEach(() => {
  rebornLoad.mockReset();
  fetchCostumeOutfitDetail.mockReset();
});

describe("classic costume detail load", () => {
  it("calls Reborn's load with Reborn's route id and awaits the outfit", async () => {
    rebornLoad.mockResolvedValue(rebornData("jp", "ready"));
    const data = (await load(eventFor("jp", "7"))) as { payload: { status: string } };
    expect(rebornLoad.mock.calls[0]![0].route.id).toBe("/costume/[region]/[id]");
    expect(data.payload.status).toBe("ready");
  });

  it("links to JP when only JP has the outfit", async () => {
    rebornLoad.mockResolvedValue(rebornData("en", "notFound"));
    fetchCostumeOutfitDetail.mockResolvedValue({ id: 7 });
    const data = (await load(eventFor("en", "7"))) as { availableIn: string[] };
    expect(data.availableIn).toEqual(["jp"]);
  });

  it("answers 404 when no region has the outfit", async () => {
    rebornLoad.mockResolvedValue(rebornData("en", "notFound"));
    fetchCostumeOutfitDetail.mockResolvedValue(null);
    await expect(load(eventFor("en", "7"))).rejects.toMatchObject({ status: 404 });
  });

  it("keeps the page without links when JP cannot say", async () => {
    rebornLoad.mockResolvedValue(rebornData("en", "notFound"));
    fetchCostumeOutfitDetail.mockRejectedValue(new Error("down"));
    const data = (await load(eventFor("en", "7"))) as { availableIn: string[] };
    expect(data.availableIn).toEqual([]);
  });
});
