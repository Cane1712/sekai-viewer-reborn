import { describe, expect, it } from "vitest";
import { isApiKeyEndpointSettingValid, resolveApiKeyUrl } from "./llm-endpoint";

const page = "https://viewer.example";

describe("resolveApiKeyUrl", () => {
  it("returns the canonical URL of an absolute http(s) URL on another origin", () => {
    expect(resolveApiKeyUrl("https://api.openai.com/v1/chat/completions", page)).toBe(
      "https://api.openai.com/v1/chat/completions"
    );
    expect(resolveApiKeyUrl("HTTP://LocalHost:11434/v1/../v1/chat", page)).toBe(
      "http://localhost:11434/v1/chat"
    );
  });

  it("rejects URLs that would resolve against the page or are not http(s)", () => {
    for (const url of [
      "api.openai.com/v1/chat/completions",
      "/v1/chat/completions",
      "//api.openai.com/v1",
      "https://viewer.example/v1/chat/completions",
      "javascript:alert(1)",
      "file:///etc/passwd",
      "data:text/plain,x",
      ""
    ]) {
      expect(resolveApiKeyUrl(url, page), url).toBeNull();
    }
  });

  it("rejects URLs without a written authority, which a browser reads as page paths", () => {
    for (const url of [
      "https:/evil.example/v1/chat/completions",
      "https:evil.example/v1",
      "http:/evil.example",
      "https:///evil.example/v1",
      "https:\\\\evil.example/v1",
      "https:/\\evil.example/v1",
      "https:\\/evil.example/v1",
      "https://evil.example\\v1"
    ]) {
      expect(resolveApiKeyUrl(url, page), url).toBeNull();
    }
  });

  it("rejects whitespace and control characters anywhere in the URL", () => {
    for (const url of [
      " https://evil.example/v1",
      "\thttps://evil.example/v1",
      "https://evil.example/v1 ",
      "https://ev il.example/v1",
      "https://ev\nil.example/v1",
      "https://evil.example/\u0000v1",
      "https://evil.example/\u007fv1",
      "https://evil.example/ v1"
    ]) {
      expect(resolveApiKeyUrl(url, page), JSON.stringify(url)).toBeNull();
    }
  });

  it("rejects URLs carrying a user name or password", () => {
    for (const url of [
      "https://user:pass@api.example/v1",
      "https://user@api.example/v1",
      "https://:pass@api.example/v1"
    ]) {
      expect(resolveApiKeyUrl(url, page), url).toBeNull();
    }
    expect(isApiKeyEndpointSettingValid("https://user:pass@api.example/v1", page)).toBe(false);
  });

  it("compares against the current page by default", () => {
    expect(resolveApiKeyUrl(`${location.origin}/v1`)).toBeNull();
  });
});

describe("isApiKeyEndpointSettingValid", () => {
  it("accepts an empty setting, which means the provider's default", () => {
    expect(isApiKeyEndpointSettingValid("  ", page)).toBe(true);
    expect(isApiKeyEndpointSettingValid("https://g.test/{model}:generateContent", page)).toBe(true);
    expect(isApiKeyEndpointSettingValid(" https://g.test/v1 ", page)).toBe(true);
    expect(isApiKeyEndpointSettingValid("api.openai.com/v1", page)).toBe(false);
    expect(isApiKeyEndpointSettingValid("https:/evil.example/v1", page)).toBe(false);
  });
});
