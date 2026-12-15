import { beforeEach, describe, expect, it, vi } from "vitest";

const config = vi.hoisted(() => ({ base: "https://assets.test" as string | null }));
vi.mock("#content/lib/server/config.js", () => ({
  getInternalRemoteAssetBaseUrl: () => config.base
}));

import { probeCardGalleryArt, probeTrimmedCardArt } from "./card-art-probe";

/** A HEAD fetcher answering each URL by the first matching part, else 404. */
const fetcherFor = (answers: [string, number | Error][]) =>
  vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    expect(init?.method).toBe("HEAD");
    const hit = answers.find(([part]) => String(url).includes(part));
    const answer = hit?.[1] ?? 404;
    if (answer instanceof Error) throw answer;
    return new Response(null, { status: answer });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

let bundle = 0;
/** The probes are cached per name: each test asks about a card of its own. */
const nextBundle = (): string => `res001_no${String(++bundle).padStart(3, "0")}`;

beforeEach(() => {
  config.base = "https://assets.test";
});

describe("probeTrimmedCardArt", () => {
  it("reports both trimmed images when the asset host has them", async () => {
    const fetcher = fetcherFor([["member_cutout_trm", 200]]);
    await expect(probeTrimmedCardArt(nextBundle(), fetcher)).resolves.toEqual({
      normal: true,
      trained: true
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("reports a missing image for a 404 or 403 answer", async () => {
    const fetcher = fetcherFor([
      ["after_training", 403],
      ["member_cutout_trm", 200]
    ]);
    await expect(probeTrimmedCardArt(nextBundle(), fetcher)).resolves.toEqual({
      normal: true,
      trained: false
    });
  });

  it("answers unknown when the host fails or cannot be reached", async () => {
    await expect(
      probeTrimmedCardArt(nextBundle(), fetcherFor([["member_cutout_trm", 500]]))
    ).resolves.toBeNull();
    await expect(
      probeTrimmedCardArt(nextBundle(), fetcherFor([["normal", new Error("timeout")]]))
    ).resolves.toBeNull();
  });

  it("asks the host once per card", async () => {
    const name = nextBundle();
    const fetcher = fetcherFor([["member_cutout_trm", 200]]);
    await probeTrimmedCardArt(name, fetcher);
    await probeTrimmedCardArt(name, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("answers unknown without an asset host or a bundle name", async () => {
    const fetcher = fetcherFor([]);
    await expect(probeTrimmedCardArt("  ", fetcher)).resolves.toBeNull();
    config.base = null;
    await expect(probeTrimmedCardArt(nextBundle(), fetcher)).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("probeCardGalleryArt", () => {
  it("lists the gallery images the host has, by kind and training state", async () => {
    const fetcher = fetcherFor([
      ["member_gacha", 404],
      ["member_small", 200],
      ["thumbnail/chara", 200],
      ["member_cutout/", 200]
    ]);
    await expect(probeCardGalleryArt(nextBundle(), [false, true], fetcher)).resolves.toEqual([
      "thumbnail:0",
      "thumbnail:1",
      "small:0",
      "small:1",
      "cutout:0",
      "cutout:1"
    ]);
    expect(fetcher).toHaveBeenCalledTimes(8);
  });

  it("probes only the asked training states", async () => {
    const fetcher = fetcherFor([
      ["after_training", 404],
      ["member_gacha", 200]
    ]);
    await expect(probeCardGalleryArt(nextBundle(), [true], fetcher)).resolves.toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(4);
    await expect(probeCardGalleryArt(nextBundle(), [false], fetcher)).resolves.toEqual(["gacha:0"]);
  });

  it("answers unknown when any image could not be checked", async () => {
    const fetcher = fetcherFor([
      ["member_small", 502],
      ["", 200]
    ]);
    await expect(probeCardGalleryArt(nextBundle(), [false], fetcher)).resolves.toBeNull();
  });

  it("answers unknown without states, a bundle name or an asset host", async () => {
    const fetcher = fetcherFor([]);
    await expect(probeCardGalleryArt(nextBundle(), [], fetcher)).resolves.toBeNull();
    await expect(probeCardGalleryArt("", [false], fetcher)).resolves.toBeNull();
    config.base = null;
    await expect(probeCardGalleryArt(nextBundle(), [false], fetcher)).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
