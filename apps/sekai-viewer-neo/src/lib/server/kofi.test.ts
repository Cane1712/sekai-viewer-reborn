import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  private: { SEKAI_API_BASE_URL: "https://api.test/api/" },
  public: { PUBLIC_KOFI_URL: "https://ko-fi.com/sekaiviewer" }
}));
vi.mock("$app/env/private", () => env.private);
vi.mock("$app/env/public", () => env.public);

const load = async () => {
  vi.resetModules();
  return import("./kofi.js");
};

const respond = (body: unknown, status = 200) =>
  vi.fn<(url: string) => Promise<Response>>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status }))
  );

describe("kofiTiers", () => {
  it("groups members by tier, then the tips", async () => {
    const { kofiTiers } = await load();
    expect(
      kofiTiers({
        members: [
          { name: "Mina", tier: "Gold" },
          { name: "Aoi", tier: "Gold" },
          { name: "Ren", tier: null },
          { name: " ", tier: "Gold" }
        ],
        tips: [{ name: "Sora" }, { name: "Sora" }, { name: "Haru" }]
      })
    ).toEqual([
      { title: "Gold", amountCents: 0, names: ["Aoi", "Mina"] },
      { title: null, amountCents: 0, names: ["Ren"] },
      { title: null, amountCents: 0, names: ["Haru", "Sora"], tips: true }
    ]);
  });

  it("is empty for an empty or odd body", async () => {
    const { kofiTiers } = await load();
    expect(kofiTiers({ members: [], tips: [] })).toEqual([]);
    expect(kofiTiers(null)).toEqual([]);
  });
});

describe("loadKofiSupporters", () => {
  beforeEach(() => {
    env.public.PUBLIC_KOFI_URL = "https://ko-fi.com/sekaiviewer";
    env.private.SEKAI_API_BASE_URL = "https://api.test/api/";
  });

  it("reads sekai-api's list once and caches it", async () => {
    const { loadKofiSupporters } = await load();
    const fetcher = respond({
      status: "success",
      data: { members: [], tips: [{ name: "Sora" }] },
      message: null
    });
    const first = await loadKofiSupporters(fetcher as unknown as typeof fetch);
    await loadKofiSupporters(fetcher as unknown as typeof fetch);
    expect(first?.[0]?.names).toEqual(["Sora"]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.test/supporters/kofi");
  });

  it("is null when Ko-fi is not linked", async () => {
    env.public.PUBLIC_KOFI_URL = "";
    const { kofiEnabled, loadKofiSupporters } = await load();
    const fetcher = respond({});
    expect(kofiEnabled()).toBe(false);
    expect(await loadKofiSupporters(fetcher as unknown as typeof fetch)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("is null when sekai-api fails before any read", async () => {
    const { loadKofiSupporters } = await load();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetcher = respond({}, 404);
    expect(await loadKofiSupporters(fetcher as unknown as typeof fetch)).toBeNull();
  });
});
