import { beforeEach, describe, expect, it, vi } from "vitest";
import { openNews } from "#lib/layers/controller.js";
import { openFramed } from "./open-news.js";

vi.mock("#lib/layers/controller.js", () => ({ openNews: vi.fn() }));

const url = "https://production-web.sekai.colorfulpalette.org/information/index.html?id=a";
const click = (init: Partial<MouseEvent> = {}) => {
  const event = {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    ...init,
    preventDefault: vi.fn()
  };
  return event as unknown as MouseEvent & { preventDefault: ReturnType<typeof vi.fn> };
};

beforeEach(() => vi.mocked(openNews).mockClear());

describe("openFramed", () => {
  it("opens a game notice in the news layer", () => {
    const event = click();
    openFramed(event, { title: "Maintenance", url });
    expect(event.preventDefault).toHaveBeenCalled();
    expect(openNews).toHaveBeenCalledWith({ title: "Maintenance", url });
  });

  it("leaves a click for a new tab or window to the browser", () => {
    for (const init of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 }
    ]) {
      const event = click(init);
      openFramed(event, { title: "Maintenance", url });
      expect(event.preventDefault).not.toHaveBeenCalled();
    }
    expect(openNews).not.toHaveBeenCalled();
  });

  it("leaves another site's link to the browser", () => {
    const event = click();
    openFramed(event, { title: "X", url: "https://twitter.com/pj_sekai" });
    openFramed(event, { title: "None", url: null });
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(openNews).not.toHaveBeenCalled();
  });
});
