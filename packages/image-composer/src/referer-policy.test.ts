import { describe, expect, it } from "vitest";
import { isRefererAllowed, parseRefererAllowlist } from "./referer-policy";

describe("parseRefererAllowlist", () => {
  it("reads hosts separated by commas or white space", () => {
    expect(parseRefererAllowlist(undefined)).toEqual([]);
    expect(parseRefererAllowlist("  ")).toEqual([]);
    expect(parseRefererAllowlist("example.org, .example.org\nlocalhost 127.0.0.1")).toEqual([
      "example.org",
      ".example.org",
      "localhost",
      "127.0.0.1"
    ]);
  });

  it.each([
    "https://example.org",
    "example.org/",
    "example.org:443",
    "Example.org",
    "*.example.org",
    "..example.org",
    "-example.org"
  ])("rejects %s", (entry) => {
    expect(() => parseRefererAllowlist(entry)).toThrow(/host name/);
  });
});

describe("isRefererAllowed", () => {
  const allowlist = ["example.org", ".example.net"];

  it.each([
    ["no Referer", null, true],
    ["the exact host", "https://example.org/cards/jp", true],
    ["the exact host on another port", "http://example.org:8080/", true],
    ["a subdomain of a suffix entry", "https://www.example.net/", true],
    ["a deeper subdomain of a suffix entry", "https://a.b.example.net/x", true],
    ["the bare domain of a suffix entry", "https://example.net/", false],
    ["a subdomain of an exact entry", "https://www.example.org/", false],
    ["a look-alike host", "https://notexample.net/", false],
    ["a host ending in an exact entry", "https://evil-example.org/", false],
    ["another host", "https://hotlinker.test/", false],
    ["a malformed value", "not a url", false],
    ["an empty value", "", false],
    ["a non-http scheme", "file:///example.org", false]
  ])("answers %s", (_label, referer, allowed) => {
    expect(isRefererAllowed(referer, allowlist)).toBe(allowed);
  });

  it("allows everything with an empty list", () => {
    expect(isRefererAllowed("https://hotlinker.test/", [])).toBe(true);
    expect(isRefererAllowed("not a url", [])).toBe(true);
  });
});
