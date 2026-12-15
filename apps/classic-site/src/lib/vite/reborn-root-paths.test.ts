import { describe, expect, it } from "vitest";
import { isRebornLibSource, rewriteRebornRootPaths } from "./reborn-root-paths";

describe("rewriteRebornRootPaths", () => {
  it("puts the base path before the app's own root-relative addresses", () => {
    expect(rewriteRebornRootPaths('fetch("/story-reader/api/x")', "/classic")).toBe(
      'fetch("/classic/story-reader/api/x")'
    );
    expect(rewriteRebornRootPaths("const a = '/live2d/assets/';", "/classic")).toBe(
      "const a = '/classic/live2d/assets/';"
    );
    expect(rewriteRebornRootPaths("`/chr_ts/${id}.png`", "/classic")).toBe(
      "`/classic/chr_ts/${id}.png`"
    );
    expect(rewriteRebornRootPaths('href="/story-reader"', "/classic")).toBe(
      'href="/classic/story-reader"'
    );
    expect(rewriteRebornRootPaths('"/chibi?x"', "/classic")).toBe('"/classic/chibi?x"');
  });

  it("leaves other strings, longer segment names and continued templates alone", () => {
    for (const code of [
      'import x from "./live2d/a"',
      '"/live2dx"',
      '"/api/live2d"',
      "`/live2d${path}`",
      '"https://example.test/live2d/a"',
      '"/sw.js"'
    ]) {
      expect(rewriteRebornRootPaths(code, "/classic")).toBe(code);
    }
  });

  it("changes nothing without a base path", () => {
    expect(rewriteRebornRootPaths('"/live2d"', "")).toBe('"/live2d"');
  });
});

describe("isRebornLibSource", () => {
  const lib = "S:/app/src/lib";
  it("matches library sources but not tests or other folders", () => {
    expect(isRebornLibSource("S:/app/src/lib/story/a.ts", lib)).toBe(true);
    expect(isRebornLibSource("S:/app/src/lib/components/B.svelte?svelte&type=style", lib)).toBe(
      true
    );
    expect(isRebornLibSource("S:/app/src/lib/story/a.test.ts", lib)).toBe(false);
    expect(isRebornLibSource("S:/app/src/routes/+page.svelte", lib)).toBe(false);
    expect(isRebornLibSource("S:/app/classic/src/lib/a.ts", lib)).toBe(false);
  });
});
