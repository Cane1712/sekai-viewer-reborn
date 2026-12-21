import { describe, expect, it } from "vitest";
import { canFrameNews, isNewsFrameState } from "./news-frame.js";

const JP = "https://production-web.sekai.colorfulpalette.org/information/index.html?id=a";
const EN = "https://n-production-web.sekai-en.com/information/index.html?id=b";

describe("canFrameNews", () => {
  it("takes the game's web view pages", () => {
    expect(canFrameNews(JP)).toBe(true);
    expect(canFrameNews(EN)).toBe(true);
  });

  it("leaves other sites, plain http and nonsense to a new tab", () => {
    expect(canFrameNews("https://twitter.com/pj_sekai")).toBe(false);
    expect(canFrameNews("http://production-web.sekai.colorfulpalette.org/x")).toBe(false);
    expect(canFrameNews("javascript:alert(1)")).toBe(false);
    expect(canFrameNews("not a url")).toBe(false);
    expect(canFrameNews(null)).toBe(false);
    expect(canFrameNews(undefined)).toBe(false);
  });
});

describe("isNewsFrameState", () => {
  it("accepts a title and a web view page", () => {
    expect(isNewsFrameState({ title: "Notice", url: JP })).toBe(true);
  });

  it("refuses anything else read back from history", () => {
    expect(isNewsFrameState({ title: "Notice", url: "https://evil.example/" })).toBe(false);
    expect(isNewsFrameState({ title: 1, url: JP })).toBe(false);
    expect(isNewsFrameState({ url: JP })).toBe(false);
    expect(isNewsFrameState(null)).toBe(false);
    expect(isNewsFrameState("x")).toBe(false);
  });
});
