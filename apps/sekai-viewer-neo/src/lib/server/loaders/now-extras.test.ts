import { MasterApiError, type MasterApi } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import { loadGameVersions, loadNowNews, parseGameVersions } from "./now-extras.js";

const apiReturning = (body: unknown): MasterApi =>
  ({ get: () => Promise.resolve(body) }) as unknown as MasterApi;
const failingApi = {
  get: () => Promise.reject(new MasterApiError("x", 503))
} as unknown as MasterApi;

describe("parseGameVersions", () => {
  it("lists every server in order", () => {
    const rows = parseGameVersions({
      jp: { appVersion: "7.2.0", dataVersion: "7.2.0.11", assetVersion: "7.2.0.10" },
      cn: { appVersion: "6.4.1" }
    });
    expect(rows?.map((row) => row.region)).toEqual(["jp", "en", "tw", "kr", "cn"]);
    expect(rows?.[0]).toEqual({ region: "jp", app: "7.2.0", data: "7.2.0.11", asset: "7.2.0.10" });
    expect(rows?.[1]).toEqual({ region: "en", app: null, data: null, asset: null });
  });

  it("is null without any version", () => {
    expect(parseGameVersions(null)).toBeNull();
    expect(parseGameVersions({})).toBeNull();
  });

  it("is null when the API fails", async () => {
    expect(await loadGameVersions(failingApi)).toBeNull();
  });
});

describe("loadNowNews", () => {
  const notice = (id: number, startAt: number) => ({
    id,
    title: `Notice ${id}`,
    informationTag: "information",
    startAt,
    browseType: "none"
  });

  it("keeps the five newest notices already out", async () => {
    const now = Date.UTC(2026, 11, 17);
    const items = [1, 2, 3, 4, 5, 6].map((id) => notice(id, now - id * 60_000));
    const body = { items: [...items, notice(7, now + 60_000)] };
    const news = await loadNowNews(apiReturning(body), "jp", now);
    expect(news?.map((item) => item.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it("is null when the API fails", async () => {
    expect(await loadNowNews(failingApi, "jp", 0)).toBeNull();
  });
});
