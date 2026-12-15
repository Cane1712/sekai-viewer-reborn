import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ base: "https://strapi.example.test/" as string | undefined }));
vi.mock("$app/env/private", () => ({
  get SEKAI_STRAPI_BASE_URL() {
    return env.base;
  }
}));

import {
  clearAnnouncementCache,
  loadAnnouncement,
  loadAnnouncementList,
  normalizeAnnouncement,
  resolveAnnouncementLanguageId
} from "./announcements";

const languages = [
  { id: 1, code: "en" },
  { id: 2, code: "zh-CN" },
  { id: 4, code: "ja" }
];

const entry = {
  id: 5,
  title: "Translation Center Guidance",
  description: "How to translate",
  content: "## Access\n\nText",
  category: "website",
  isPin: true,
  created_at: "2021-01-08T20:59:50.799Z",
  user: { id: 1, nickname: "someone", avatar: null }
};

const createFetcher = () =>
  vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url.endsWith("/languages")) return Response.json(languages);
    if (url.includes("/announcements/language/count")) return Response.json(12);
    if (url.includes("/announcements/language?")) return Response.json([entry]);
    if (url.endsWith("/announcements/5")) return Response.json(entry);
    return new Response("not found", { status: 404 });
  });

beforeEach(() => {
  env.base = "https://strapi.example.test/";
  clearAnnouncementCache();
});
afterEach(() => vi.restoreAllMocks());

describe("announcement loaders", () => {
  it("matches the interface language like classic, falling back to English", () => {
    expect(resolveAnnouncementLanguageId("zh-CN", languages)).toBe(2);
    expect(resolveAnnouncementLanguageId("ja-JP", languages)).toBe(4);
    expect(resolveAnnouncementLanguageId("fr", languages)).toBe(1);
  });

  it("keeps only the fields the pages show", () => {
    expect(normalizeAnnouncement(entry)).toEqual({
      id: 5,
      title: "Translation Center Guidance",
      description: "How to translate",
      category: "website",
      isPin: true,
      createdAt: "2021-01-08T20:59:50.799Z"
    });
    expect(normalizeAnnouncement({ id: "x" })).toBeNull();
  });

  it("loads a page of the language's announcements with the total, and caches it", async () => {
    const fetcher = createFetcher();
    const result = await loadAnnouncementList({ uiLocale: "ja-JP", page: 2, fetcher });

    expect(result).toEqual({
      status: "ready",
      total: 31,
      items: [expect.objectContaining({ id: 5, isPin: true })]
    });
    const listUrl = fetcher.mock.calls
      .map(([url]) => String(url))
      .find((url) => url.includes("language?"));
    expect(listUrl).toContain(
      "https://strapi.example.test/announcements/language?_limit=30&_start=30"
    );
    expect(listUrl).toContain("targetLangs[]=4");

    await loadAnnouncementList({ uiLocale: "ja-JP", page: 2, fetcher });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("reports unavailable without a base URL and error when Strapi fails", async () => {
    env.base = undefined;
    expect(await loadAnnouncementList({ uiLocale: "en", fetcher: createFetcher() })).toEqual({
      status: "unavailable"
    });

    env.base = "https://strapi.example.test";
    const failing = vi.fn(async () => new Response("down", { status: 503 }));
    expect(await loadAnnouncementList({ uiLocale: "en", fetcher: failing })).toEqual({
      status: "error"
    });
  });

  it("reports the English list standing in for a language when the language list failed", async () => {
    const working = createFetcher();
    const fetcher = vi.fn(async (input: string | URL | Request) =>
      String(input).endsWith("/languages") ? new Response("down", { status: 503 }) : working(input)
    );
    const onIncomplete = vi.fn();

    const result = await loadAnnouncementList({ uiLocale: "ja-JP", fetcher, onIncomplete });

    expect(result.status).toBe("ready");
    expect(onIncomplete).toHaveBeenCalledOnce();
  });

  it("parses a detail's Markdown and maps a missing id to not-found", async () => {
    const fetcher = createFetcher();
    const result = await loadAnnouncement("5", fetcher);
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.announcement.body[0]).toMatchObject({ type: "heading", level: 2 });
      expect(result.announcement).not.toHaveProperty("user");
    }

    expect(await loadAnnouncement("6", fetcher)).toEqual({ status: "not-found" });
    expect(await loadAnnouncement("../x", fetcher)).toEqual({ status: "not-found" });
  });
});
