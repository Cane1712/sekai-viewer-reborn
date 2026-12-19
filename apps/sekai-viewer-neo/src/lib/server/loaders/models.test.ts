import { MasterApiError, type MasterApi, type Query } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import { loadModel } from "./models.js";

type Call = [string, Query | undefined];

const costume = (spine: unknown, live2d?: string) => ({
  spineAssetbundleName: spine,
  live2dAssetbundleName: live2d
});

const miku = {
  characterId: 21,
  prefix: "Wonderland",
  supportUnit: "none"
};

/** A fake API: the card at `cards/<region>/<id>`, a paged costume list, 404 elsewhere. */
const fakeApi = (
  options: {
    card?: Record<string, unknown>;
    costumePages?: Record<string, unknown>[];
    failCostumes?: boolean;
  } = {}
) => {
  const calls: Call[] = [];
  const pages = options.costumePages ?? [{ items: [], pagination: { total_pages: 1 } }];
  const api: MasterApi = {
    get: (path, query) => {
      calls.push([path, query]);
      if (/^cards\//.test(path)) return Promise.resolve(options.card ?? miku);
      if (path.startsWith("costume2ds/")) {
        if (options.failCostumes) {
          return Promise.reject(new MasterApiError(path, 503, "unavailable"));
        }
        return Promise.resolve(pages[Number(query?.page) - 1] ?? { items: [] });
      }
      return Promise.reject(new MasterApiError(path, 404, "Not found"));
    }
  };
  return { api, calls };
};

describe("loadModel", () => {
  it("rejects a key that is neither a card nor a character", async () => {
    const { api, calls } = fakeApi();
    for (const key of ["", "card", "card-", "cards-1", "character-x", "card-1234567890"]) {
      await expect(loadModel(api, "jp", key)).rejects.toMatchObject({ status: 404 });
    }
    expect(calls).toEqual([]);
  });

  it("reads a card's character and prefix, and lists that character's chibi models", async () => {
    const { api, calls } = fakeApi({
      costumePages: [
        {
          items: [
            costume("sd_21miku_normal", "v2_21miku_normal"),
            costume("sd_21miku_normal", "v2_21miku_other"),
            costume("sd_01ichika_normal"),
            costume("sd_21miku_idol"),
            costume(null),
            costume("no_character")
          ],
          pagination: { total_pages: 1 }
        }
      ]
    });
    const data = await loadModel(api, "en", "card-120");

    expect(data.region).toBe("en");
    expect(data.key).toBe("card-120");
    expect(data.subject).toEqual({
      kind: "card",
      id: 120,
      characterId: 21,
      title: "Wonderland",
      supportUnit: null
    });
    // A model is listed once, with the Live2D costume of its first row.
    expect(data.chibis).toEqual([
      { name: "sd_21miku_normal", live2d: "v2_21miku_normal" },
      { name: "sd_21miku_idol", live2d: null }
    ]);
    // The card is the region's; chibi models always come from the JP costume list.
    expect(calls[0]).toEqual(["cards/en/120", undefined]);
    expect(calls[1]).toEqual(["costume2ds/jp/list", { page: 1, page_size: 100 }]);
  });

  it("keeps a support unit and falls back to the nested character and an empty title", async () => {
    const { api } = fakeApi({ card: { character: { id: 5 }, supportUnit: "idol" } });
    const data = await loadModel(api, "jp", "card-9");
    expect(data.subject).toEqual({
      kind: "card",
      id: 9,
      characterId: 5,
      title: "",
      supportUnit: "idol"
    });
  });

  it("answers 404 for a card without a character", async () => {
    const { api } = fakeApi({ card: { prefix: "Orphan" } });
    await expect(loadModel(api, "jp", "card-9")).rejects.toMatchObject({ status: 404 });
  });

  it("opens a character directly and reads every costume page", async () => {
    const { api, calls } = fakeApi({
      costumePages: [
        { items: [costume("sd_05airi_a")], pagination: { total_pages: 3 } },
        { items: [costume("sd_05airi_b")] },
        { items: [costume("sd_06shiho_a"), costume("sd_05airi_c")] }
      ]
    });
    const data = await loadModel(api, "jp", "character-5");

    expect(data.subject).toEqual({ kind: "character", id: 5, characterId: 5 });
    expect(data.chibis.map((chibi) => chibi.name)).toEqual([
      "sd_05airi_a",
      "sd_05airi_b",
      "sd_05airi_c"
    ]);
    expect(calls.map(([path, query]) => [path, query?.page])).toEqual([
      ["costume2ds/jp/list", 1],
      ["costume2ds/jp/list", 2],
      ["costume2ds/jp/list", 3]
    ]);
  });

  it("caps the costume pages at twenty", async () => {
    const { api, calls } = fakeApi({
      costumePages: [{ items: [], pagination: { total_pages: 99 } }]
    });
    await loadModel(api, "jp", "character-1");
    expect(calls).toHaveLength(20);
  });

  it("rejects a character beyond the 26 playable ones", async () => {
    const { api } = fakeApi();
    await expect(loadModel(api, "jp", "character-27")).rejects.toMatchObject({ status: 404 });
    await expect(loadModel(api, "jp", "character-26")).resolves.toMatchObject({
      subject: { characterId: 26 }
    });
  });

  it("shows no chibi models when the costume list cannot be read", async () => {
    const { api } = fakeApi({ failCostumes: true });
    const data = await loadModel(api, "jp", "character-21");
    expect(data.chibis).toEqual([]);
    expect(data.subject.characterId).toBe(21);
  });
});
