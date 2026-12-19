// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ locale: "en", t: (key: string) => `name:${key}` })
}));
vi.mock("$app/paths", () => ({ asset: (path: string) => `/${path}` }));

const { default: CharacterList } = await import("./CharacterList.svelte");
const { default: Segmented } = await import("../Segmented.svelte");

// Widths jsdom does not lay out: what sits in an invisible copy measures `needed` (`short` when
// it holds given names), the rest `room`.
const widths = { room: 0, needed: 0, short: 0 };
const isShort = (text: string | null): boolean =>
  /character\.short|^(Ichika|Saki)$/.test(text ?? "");
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (
    this: HTMLElement
  ) {
    if (!this.closest(".invisible:not(.inset-x-0)")) return widths.room;
    return isShort(this.textContent) ? widths.short : widths.needed;
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CharacterList", () => {
  it("shows the names when the whole line fits", async () => {
    widths.room = 500;
    widths.needed = 400;
    render(CharacterList, { ids: [1, 2] });
    await tick();
    const list = screen.getByRole("list");
    expect(list.textContent).toContain("name:character.1");
    expect(list.textContent).toContain("name:character.2");
  });

  it("shows the given names when only they fit, the full names still read", async () => {
    widths.room = 300;
    widths.needed = 400;
    widths.short = 250;
    render(CharacterList, { ids: [1, 2] });
    await tick();
    const list = screen.getByRole("list");
    expect(list.textContent).toContain("name:character.short.1");
    expect(list.textContent).not.toContain("name:character.1");
    expect(screen.getByAltText("name:character.1")).toBeTruthy();
  });

  it("shows the avatars alone, still named, when the line would not fit", async () => {
    widths.room = 300;
    widths.needed = 400;
    widths.short = 350;
    render(CharacterList, { ids: [1, 2] });
    await tick();
    const list = screen.getByRole("list");
    expect(list.textContent?.trim()).toBe("");
    expect(screen.getByAltText("name:character.1")).toBeTruthy();
    expect(screen.getAllByRole("listitem")[1].getAttribute("title")).toBe("name:character.2");
  });

  it("links each character to their page when asked", async () => {
    widths.room = 0;
    render(CharacterList, { ids: [3], link: true });
    await tick();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/characters?c=3");
  });
});

describe("Segmented with characters", () => {
  const options = [
    { value: "1", label: "Ichika Hoshino", shortLabel: "Ichika", character: 1 },
    { value: "2", label: "Saki Tenma", shortLabel: "Saki", character: 2 }
  ];

  it("shows each avatar with its label when the labels fit", async () => {
    widths.room = 400;
    widths.needed = 100;
    render(Segmented, { label: "Oshi", options, value: "1", onchange: vi.fn() });
    await tick();
    expect(screen.getByRole("radio", { name: "Saki Tenma" }).textContent).toContain("Saki Tenma");
  });

  it("shows the short labels when only they fit, the full ones still read", async () => {
    widths.room = 200;
    widths.needed = 100;
    widths.short = 50;
    render(Segmented, { label: "Oshi", options, value: "1", onchange: vi.fn() });
    await tick();
    const saki = screen.getByRole("radio", { name: "Saki Tenma" });
    expect(saki.textContent?.trim()).toBe("Saki");
  });

  it("shows the avatars alone, named for screen readers, when a label would not fit", async () => {
    widths.room = 120;
    widths.needed = 100;
    widths.short = 60;
    render(Segmented, { label: "Oshi", options, value: "1", onchange: vi.fn() });
    await tick();
    const saki = screen.getByRole("radio", { name: "Saki Tenma" });
    expect(saki.textContent?.trim()).toBe("");
    expect(saki.getAttribute("title")).toBe("Saki Tenma");
  });
});
