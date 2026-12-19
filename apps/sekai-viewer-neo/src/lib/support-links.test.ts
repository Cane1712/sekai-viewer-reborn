import { describe, expect, it } from "vitest";
import { kofiUrl, patreonUrl } from "./support-links.js";

describe("support links", () => {
  it("keeps the provider's own https links", () => {
    expect(patreonUrl(" https://www.patreon.com/sekaiviewer ")).toBe(
      "https://www.patreon.com/sekaiviewer"
    );
    expect(kofiUrl("https://ko-fi.com/sekaiviewer")).toBe("https://ko-fi.com/sekaiviewer");
  });

  it("drops anything else", () => {
    expect(patreonUrl(undefined)).toBeNull();
    expect(patreonUrl("")).toBeNull();
    expect(patreonUrl("http://patreon.com/x")).toBeNull();
    expect(patreonUrl("https://patreon.com.evil.test/x")).toBeNull();
    expect(kofiUrl("https://user:pw@ko-fi.com/x")).toBeNull();
    expect(kofiUrl("https://ko-fi.com:8443/x")).toBeNull();
    expect(kofiUrl("not a url")).toBeNull();
  });
});
