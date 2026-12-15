import { describe, expect, it } from "vitest";
import { parseMarkdownInline, safeMarkdownHref } from "./markdown";

describe("safeMarkdownHref", () => {
  it("puts same-site paths under the classic base path", () => {
    expect(safeMarkdownHref("/cards/jp")).toBe("/classic/cards/jp");
    expect(safeMarkdownHref(" /event/jp/1?tab=2#top ")).toBe("/classic/event/jp/1?tab=2#top");
    expect(safeMarkdownHref("/")).toBe("/classic/");
    expect(safeMarkdownHref("/musics/jp?q=a%20b&sort=id/desc#list")).toBe(
      "/classic/musics/jp?q=a%20b&sort=id/desc#list"
    );
  });

  it("resolves dot segments so a same-site path stays under the base path", () => {
    expect(safeMarkdownHref("/../cards/jp")).toBe("/classic/cards/jp");
    expect(safeMarkdownHref("/%2e%2e/cards/jp")).toBe("/classic/cards/jp");
    expect(safeMarkdownHref("/%2E%2E/%2e/cards/jp")).toBe("/classic/cards/jp");
    expect(safeMarkdownHref("/a/../../cards/jp")).toBe("/classic/cards/jp");
    expect(safeMarkdownHref("/a\\..\\..\\cards/jp")).toBe("/classic/cards/jp");
    expect(safeMarkdownHref("/cards/./jp/..?x=1#y")).toBe("/classic/cards/?x=1#y");
  });

  it("rejects a same-site path that resolves to another host", () => {
    expect(safeMarkdownHref("/.//evil.example/path")).toBeNull();
    expect(safeMarkdownHref("/a/..//evil.example")).toBeNull();
  });

  it("keeps web, mail and fragment links", () => {
    expect(safeMarkdownHref("https://example.test/a")).toBe("https://example.test/a");
    expect(safeMarkdownHref("mailto:someone@example.test")).toBe("mailto:someone@example.test");
    expect(safeMarkdownHref("#notes")).toBe("#notes");
  });

  it("rejects values a browser would read as another host or another scheme", () => {
    for (const href of [
      "//evil.example/path",
      "/\\evil.example/path",
      "/\t/evil.example/path",
      "/\n/evil.example/path",
      "/\u0000/evil.example",
      "\\\\evil.example/path",
      "https://exa\tmple.test/",
      "javascript:alert(1)",
      "data:text/html,x",
      ""
    ]) {
      expect(safeMarkdownHref(href), JSON.stringify(href)).toBeNull();
    }
  });
});

describe("parseMarkdownInline links", () => {
  it("links a root-relative target under the base path", () => {
    expect(parseMarkdownInline("[Cards](/cards/jp)")).toEqual([
      { type: "link", href: "/classic/cards/jp", children: [{ type: "text", text: "Cards" }] }
    ]);
  });

  it("shows the label as text when the target would leave the site", () => {
    expect(parseMarkdownInline("[x](</\t/evil.example>)")).toEqual([{ type: "text", text: "x" }]);
    expect(parseMarkdownInline("[x](/\\evil.example/path)")).toEqual([{ type: "text", text: "x" }]);
  });

  it("parses no link inside a link label and keeps its other formatting", () => {
    expect(parseMarkdownInline("[https://example.org](https://example.org)")).toEqual([
      {
        type: "link",
        href: "https://example.org/",
        children: [{ type: "text", text: "https://example.org" }]
      }
    ]);
    expect(
      parseMarkdownInline("[**see <https://a.example>** and [b](/b)](https://example.org)")
    ).toEqual([
      {
        type: "link",
        href: "https://example.org/",
        children: [
          { type: "strong", children: [{ type: "text", text: "see <https://a.example>" }] },
          { type: "text", text: " and [b](/b)" }
        ]
      }
    ]);
  });

  it("keeps only absolute http(s) image sources", () => {
    expect(parseMarkdownInline("![alt](/images/a.png)")).toEqual([{ type: "text", text: "alt" }]);
    expect(parseMarkdownInline("![alt](https://img.example.test/a.png)")).toEqual([
      { type: "image", src: "https://img.example.test/a.png", alt: "alt" }
    ]);
  });
});
