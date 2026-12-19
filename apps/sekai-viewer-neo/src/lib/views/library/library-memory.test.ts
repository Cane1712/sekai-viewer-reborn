import { describe, expect, it } from "vitest";
import {
  emptyMemory,
  rememberVisit,
  rememberedTabHref,
  type LibraryMemory
} from "./library-memory.js";

const visit = (memory: LibraryMemory, search: string): LibraryMemory =>
  rememberVisit(memory, new URLSearchParams(search));

describe("library tab memory", () => {
  it("carries the shared conditions to the tabs that take them", () => {
    const memory = visit(emptyMemory, "cat=cards&c=20&attr=cute&unit=school_refusal&q=miku");
    expect(rememberedTabHref("all", memory)).toBe("/library?c=20&attr=cute&q=miku");
    expect(rememberedTabHref("songs", memory)).toBe(
      "/library?cat=songs&unit=school_refusal&q=miku"
    );
    expect(rememberedTabHref("costumes", memory)).toBe("/library?cat=costumes&c=20&q=miku");
    expect(rememberedTabHref("gacha", memory)).toBe("/library?cat=gacha");
    expect(rememberedTabHref("news", memory)).toBe("/library?cat=news&q=miku");
    expect(rememberedTabHref("frames", memory)).toBe("/library?cat=frames");
  });

  it("brings back a tab's own filters and sort, without its page", () => {
    let memory = visit(emptyMemory, "cat=events&type=marathon&sort=startAt&order=asc&page=3");
    memory = visit(memory, "cat=cards&rarity=rarity_4");
    expect(rememberedTabHref("events", memory)).toBe(
      "/library?cat=events&type=marathon&sort=startAt&order=asc"
    );
    expect(rememberedTabHref("cards", memory)).toBe("/library?cat=cards&rarity=rarity_4");
    memory = visit(memory, "cat=fixtures&genre=2");
    expect(rememberedTabHref("fixtures", memory)).toBe("/library?cat=fixtures&genre=2");
  });

  it("keeps a condition a tab does not take, and clears one it takes but shows empty", () => {
    let memory = visit(emptyMemory, "c=17,20&attr=cool");
    memory = visit(memory, "cat=gacha&ongoing=1");
    expect(memory.shared.characters).toEqual([17, 20]);
    expect(memory.shared.attr).toBe("cool");
    memory = visit(memory, "cat=cards&c=17,20");
    expect(memory.shared.attr).toBeNull();
    expect(rememberedTabHref("all", memory)).toBe("/library?c=17%2C20");
  });

  it("gives a one-character list one character only, and keeps several chosen elsewhere", () => {
    let memory = visit(emptyMemory, "c=17,20");
    expect(rememberedTabHref("stamps", memory)).toBe("/library?cat=stamps");
    memory = visit(memory, "cat=stamps");
    expect(memory.shared.characters).toEqual([17, 20]);
    memory = visit(memory, "cat=stamps&c=5");
    expect(rememberedTabHref("cards", memory)).toBe("/library?cat=cards&c=5");
    memory = visit(memory, "cat=stamps");
    expect(memory.shared.characters).toEqual([]);
  });
});
