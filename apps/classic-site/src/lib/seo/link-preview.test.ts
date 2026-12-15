import { describe, expect, it } from "vitest";
import { buildDefaultLinkPreview, readPageSeo } from "./link-preview";

describe("buildDefaultLinkPreview", () => {
  it("builds the page URL and the thumbnail URL on the request origin", () => {
    expect(buildDefaultLinkPreview(new URL("https://viewer.example/cards/jp?page=2#top"))).toEqual({
      pageUrl: "https://viewer.example/cards/jp",
      imageUrl: "https://viewer.example/images/thumbnail.jpg"
    });
  });

  it("never points at sekai.best", () => {
    const preview = buildDefaultLinkPreview(new URL("https://viewer.example/"));
    expect(preview?.pageUrl).toBe("https://viewer.example/");
    expect(preview?.imageUrl.startsWith("https://viewer.example/")).toBe(true);
  });

  it("takes another image path for an app that serves its static files elsewhere", () => {
    expect(
      buildDefaultLinkPreview(
        new URL("https://viewer.example/eventtracker/jp"),
        "/_tools/static/images/thumbnail.jpg"
      )?.imageUrl
    ).toBe("https://viewer.example/_tools/static/images/thumbnail.jpg");
  });

  it("keeps the base path of a page-relative image path", () => {
    expect(
      buildDefaultLinkPreview(
        new URL("https://viewer.example/classic/card/jp/4"),
        "../../images/thumbnail.jpg"
      )?.imageUrl
    ).toBe("https://viewer.example/classic/images/thumbnail.jpg");
    expect(
      buildDefaultLinkPreview(
        new URL("https://viewer.example/classic/about"),
        "./images/thumbnail.jpg"
      )?.imageUrl
    ).toBe("https://viewer.example/classic/images/thumbnail.jpg");
  });

  it("returns null without an http origin", () => {
    expect(buildDefaultLinkPreview(null)).toBe(null);
    expect(buildDefaultLinkPreview(new URL("file:///index.html"))).toBe(null);
  });
});

describe("readPageSeo", () => {
  const seo = {
    pageTitle: "Card | Cards | Sekai Viewer",
    title: "Card",
    description: "",
    imageUrl: "",
    canonicalUrl: "https://viewer.example/card/jp/1",
    componentJson: "",
    inlineScriptHtml: ""
  };

  it("reads a per-item preview from page data", () => {
    expect(readPageSeo({ seo })).toBe(seo);
  });

  it("returns null when the page has none", () => {
    expect(readPageSeo({ seo: null })).toBe(null);
    expect(readPageSeo({})).toBe(null);
    expect(readPageSeo(undefined)).toBe(null);
    expect(readPageSeo({ seo: { title: 1 } })).toBe(null);
  });
});
