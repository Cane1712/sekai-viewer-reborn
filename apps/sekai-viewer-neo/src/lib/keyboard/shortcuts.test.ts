// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { isTypingTarget, matchShortcut, type ShortcutKey } from "./shortcuts.js";

const press = (key: string, extra: Partial<ShortcutKey> = {}): ShortcutKey => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  typing: false,
  ...extra
});

const on = { singleKeys: true };

describe("matchShortcut", () => {
  it("maps the single keys", () => {
    expect(matchShortcut(press("/"), on)).toEqual({ type: "focus-search" });
    expect(matchShortcut(press("?"), on)).toEqual({ type: "open-layer", id: "shortcuts" });
    expect(matchShortcut(press(","), on)).toBeNull();
  });

  it("goes to the entries by their order", () => {
    expect(matchShortcut(press("1"), on)).toEqual({ type: "go", id: "now" });
    expect(matchShortcut(press("3"), on)).toEqual({ type: "go", id: "library" });
    expect(matchShortcut(press("4"), on)).toEqual({ type: "go", id: "me" });
    expect(matchShortcut(press("5"), on)).toBeNull();
  });

  it("focuses search with Ctrl K or ⌘K, even while typing or with single keys off", () => {
    const off = { singleKeys: false };
    expect(matchShortcut(press("k", { ctrlKey: true }), off)).toEqual({ type: "focus-search" });
    expect(matchShortcut(press("K", { metaKey: true, typing: true }), on)).toEqual({
      type: "focus-search"
    });
    expect(matchShortcut(press("k", { ctrlKey: true, shiftKey: true }), on)).toBeNull();
  });

  it("leaves single keys alone while typing, with a modifier or when turned off", () => {
    expect(matchShortcut(press("/", { typing: true }), on)).toBeNull();
    expect(matchShortcut(press("1", { altKey: true }), on)).toBeNull();
    expect(matchShortcut(press("2", { metaKey: true }), on)).toBeNull();
    expect(matchShortcut(press("/"), { singleKeys: false })).toBeNull();
    expect(matchShortcut(press("?"), { singleKeys: false })).toBeNull();
  });
});

describe("isTypingTarget", () => {
  it("is true for text fields and editable elements only", () => {
    const text = document.createElement("input");
    const search = Object.assign(document.createElement("input"), { type: "search" });
    const checkbox = Object.assign(document.createElement("input"), { type: "checkbox" });
    const editable = document.createElement("div");
    editable.contentEditable = "true";
    Object.defineProperty(editable, "isContentEditable", { value: true });
    expect(isTypingTarget(text)).toBe(true);
    expect(isTypingTarget(search)).toBe(true);
    expect(isTypingTarget(document.createElement("textarea"))).toBe(true);
    expect(isTypingTarget(editable)).toBe(true);
    expect(isTypingTarget(checkbox)).toBe(false);
    expect(isTypingTarget(document.createElement("button"))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
