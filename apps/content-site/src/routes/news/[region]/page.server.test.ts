import { describe, expect, it, vi } from "vitest";

const { loadGameNews } = vi.hoisted(() => ({ loadGameNews: vi.fn() }));
vi.mock("#lib/server/game-news.js", () => ({ loadGameNews }));

import { load } from "./+page.server";

const runLoad = (region: string) =>
  load({ params: { region } } as Parameters<typeof load>[0]) as unknown as {
    region: string;
    news: Promise<unknown>;
  };

describe("game news page load", () => {
  it("normalizes the route region and streams the news without awaiting it", async () => {
    let resolveNews: (value: unknown) => void = () => {};
    loadGameNews.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveNews = resolve;
      })
    );

    const result = runLoad("unsupported");

    expect(loadGameNews).toHaveBeenCalledWith("jp");
    expect(result.region).toBe("jp");
    expect(result.news).toBeInstanceOf(Promise);
    resolveNews({ status: "empty" });
    await expect(result.news).resolves.toEqual({ status: "empty" });
  });

  it("resolves a rejected load to the error state", async () => {
    loadGameNews.mockRejectedValueOnce(new Error("network"));

    await expect(runLoad("en").news).resolves.toEqual({ status: "error" });
  });
});
