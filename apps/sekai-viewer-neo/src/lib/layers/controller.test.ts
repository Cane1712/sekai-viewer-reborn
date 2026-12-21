// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "$app/state";
import { navigate } from "#lib/navigate.js";
import {
  closeLayersTo,
  closeTopLayer,
  closeTopLayerThen,
  currentLayers,
  moveLayersToRegion,
  openAddServer,
  openOwnCard,
  openGallery,
  openHref,
  openLayer,
  openNews,
  openShare,
  pageUrl,
  replaceTopHref,
  settleLayersAfterLoad
} from "./controller.js";
import type { LayerEntry } from "./layers.js";

vi.mock("#lib/navigate.js", () => ({ navigate: vi.fn() }));
vi.mock("#lib/prefs/view-url.js", () => ({ viewHref: (href: string) => href }));

const state = (value: object): void => {
  page.state = value as App.PageState;
};
const settings: LayerEntry = { id: "settings", key: "a" };
const card: LayerEntry = { id: "card", key: "b", href: "/card/en/1" };
const song: LayerEntry = { id: "song", key: "c", href: "/music/en/2" };
const nav = vi.mocked(navigate);
let go: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  page.url = new URL("http://localhost/library?x=1");
  state({});
  nav.mockClear();
  go = vi.spyOn(history, "go").mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe("pageUrl", () => {
  it("is the page's own URL, behind a layer's", () => {
    page.url = new URL("http://localhost/card/en/1");
    state({ base: "http://localhost/library?x=2", layers: [card] });
    expect(pageUrl().href).toBe("http://localhost/library?x=2");
  });

  it("is page.url without a base", () => {
    expect(pageUrl().href).toBe("http://localhost/library?x=1");
  });
});

describe("currentLayers", () => {
  it("reads the stack from the page state", () => {
    state({ layers: [settings, { id: "bogus", key: "z" }] });
    expect(currentLayers()).toEqual([settings]);
  });
});

describe("openLayer", () => {
  it("pushes a shallow entry with the new stack and the page's URL", () => {
    openLayer("settings");
    expect(nav).toHaveBeenCalledOnce();
    const [href, options] = nav.mock.calls[0] as [string, { state: { layers: LayerEntry[] } }];
    expect(href).toBe("http://localhost/library?x=1");
    expect(options).toMatchObject({ shallow: true, persistState: true });
    expect(options.state.layers).toHaveLength(1);
    expect(options.state.layers[0]).toMatchObject({ id: "settings" });
    expect(options.state).toMatchObject({ base: "http://localhost/library?x=1" });
  });

  it("does nothing when that layer is on top already", () => {
    state({ layers: [settings] });
    openLayer("settings");
    expect(nav).not.toHaveBeenCalled();
    expect(go).not.toHaveBeenCalled();
  });

  it("steps back through history when the layer is further down", () => {
    state({ layers: [settings, card] });
    openLayer("settings");
    expect(go).toHaveBeenCalledWith(-1);
    expect(nav).not.toHaveBeenCalled();
  });

  it("uses the top content layer's URL for the address bar", () => {
    state({ layers: [card] });
    openLayer("settings");
    expect(nav.mock.calls[0][0]).toBe("/card/en/1");
  });
});

describe("openGallery and openShare", () => {
  it("stacks a gallery on top", () => {
    state({ layers: [settings] });
    const gallery = { images: [], index: 0 } as never;
    openGallery(gallery);
    const options = nav.mock.calls[0][1] as { state: { layers: LayerEntry[] } };
    expect(options.state.layers.map((entry) => entry.id)).toEqual(["settings", "gallery"]);
    expect(options.state.layers[1].gallery).toBe(gallery);
  });

  it("stacks a share sheet, replacing one already on top", () => {
    const share = { url: "http://x" } as never;
    state({ layers: [settings, { id: "share", key: "s", share: {} }] });
    openShare(share);
    const options = nav.mock.calls[0][1] as { state: { layers: LayerEntry[] } };
    expect(options.state.layers.map((entry) => entry.id)).toEqual(["settings", "share"]);
    expect(options.state.layers[1].share).toBe(share);
  });

  it("adds a share sheet over any other top layer", () => {
    state({ layers: [settings] });
    openShare({ url: "http://x" } as never);
    const options = nav.mock.calls[0][1] as { state: { layers: LayerEntry[] } };
    expect(options.state.layers.map((entry) => entry.id)).toEqual(["settings", "share"]);
  });
});

describe("openNews", () => {
  it("stacks a notice, replacing one already on top", () => {
    const news = { title: "B", url: "https://production-web.sekai.colorfulpalette.org/b" };
    state({ layers: [settings, { id: "news", key: "n", news: { ...news, title: "A" } }] });
    openNews(news);
    const options = nav.mock.calls[0][1] as { state: { layers: LayerEntry[] } };
    expect(options.state.layers.map((entry) => entry.id)).toEqual(["settings", "news"]);
    expect(options.state.layers[1].news).toBe(news);
  });

  it("adds a notice over any other top layer", () => {
    state({ layers: [settings] });
    openNews({ title: "A", url: "https://production-web.sekai.colorfulpalette.org/a" });
    const options = nav.mock.calls[0][1] as { state: { layers: LayerEntry[] } };
    expect(options.state.layers.map((entry) => entry.id)).toEqual(["settings", "news"]);
  });
});

describe("openHref", () => {
  it("opens a content layer by its URL, keeping the query", () => {
    expect(openHref("/card/en/12?tab=x")).toBe(true);
    const [href, options] = nav.mock.calls[0] as [string, { state: { layers: LayerEntry[] } }];
    expect(href).toBe("/card/en/12?tab=x");
    expect(options.state.layers[0]).toMatchObject({ id: "card", href: "/card/en/12?tab=x" });
  });

  it("returns false for another origin or a path that is no layer", () => {
    expect(openHref("https://example.com/card/en/1")).toBe(false);
    expect(openHref("/library")).toBe(false);
    expect(nav).not.toHaveBeenCalled();
  });

  it("returns true without navigating when that layer is on top", () => {
    state({ layers: [card] });
    expect(openHref("/card/en/1")).toBe(true);
    expect(nav).not.toHaveBeenCalled();
  });
});

describe("replaceTopHref", () => {
  it("replaces the top content layer's URL in place", () => {
    state({ layers: [settings, card] });
    replaceTopHref("/card/en/1?tab=story");
    const [href, options] = nav.mock.calls[0] as [
      string,
      { state: { layers: LayerEntry[] }; replace: boolean }
    ];
    expect(href).toBe("/card/en/1?tab=story");
    expect(options.replace).toBe(true);
    expect(options.state.layers).toEqual([settings, { ...card, href: "/card/en/1?tab=story" }]);
  });

  it("does nothing when the top layer has no URL, or there is none", () => {
    replaceTopHref("/x");
    state({ layers: [settings] });
    replaceTopHref("/x");
    expect(nav).not.toHaveBeenCalled();
  });
});

describe("closeLayersTo and closeTopLayer", () => {
  it("steps back by the number of layers to close", () => {
    state({ layers: [settings, card, song] });
    closeLayersTo(1);
    expect(go).toHaveBeenCalledWith(-2);
    closeLayersTo(0);
    expect(go).toHaveBeenLastCalledWith(-3);
  });

  it("does nothing when there is nothing to close", () => {
    state({ layers: [settings] });
    closeLayersTo(1);
    closeTopLayer.call(null);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("closes the top layer with one step", () => {
    state({ layers: [settings, card] });
    closeTopLayer();
    expect(go).toHaveBeenCalledWith(-1);
  });
});

describe("settleLayersAfterLoad", () => {
  it("does nothing without layers", () => {
    settleLayersAfterLoad();
    expect(nav).not.toHaveBeenCalled();
  });

  it("does nothing when no layer is a content layer", () => {
    state({ layers: [settings] });
    settleLayersAfterLoad();
    expect(nav).not.toHaveBeenCalled();
  });

  it("drops the content layer and those under it, keeping the ones above", () => {
    state({ layers: [settings, card, { id: "shortcuts", key: "d" }] });
    settleLayersAfterLoad();
    expect(nav).toHaveBeenCalledWith("http://localhost/library?x=1", {
      state: { layers: [{ id: "shortcuts", key: "d" }] },
      shallow: true,
      replace: true
    });
  });

  it("clears the state when every layer is dropped", () => {
    state({ layers: [settings, card] });
    settleLayersAfterLoad();
    expect(nav.mock.calls[0][1]).toEqual({ state: {}, shallow: true, replace: true });
  });
});

describe("openAddServer", () => {
  it("pushes the sheet with its server on top", () => {
    state({ layers: [card] });
    openAddServer("tw", "wanted");
    expect(nav).toHaveBeenCalledWith("/card/en/1", {
      state: {
        layers: [
          card,
          { id: "addServer", key: expect.any(String), region: "tw", addKind: "wanted" }
        ],
        base: "http://localhost/library?x=1"
      },
      shallow: true,
      persistState: true
    });
  });

  it("does not stack a second one", () => {
    state({ layers: [{ id: "addServer", key: "s", region: "kr" }] });
    openAddServer("tw", "owned");
    expect(nav).not.toHaveBeenCalled();
  });
});

describe("openOwnCard", () => {
  it("pushes the owned sheet for the card, replacing one already on top", () => {
    state({ layers: [card, { id: "ownCard", key: "o", region: "jp", cardId: 3 }] });
    openOwnCard("en", 7);
    expect(nav).toHaveBeenCalledWith("/card/en/1", {
      state: {
        layers: [card, { id: "ownCard", key: expect.any(String), region: "en", cardId: 7 }],
        base: "http://localhost/library?x=1"
      },
      shallow: true,
      persistState: true
    });
  });
});

describe("closeTopLayerThen", () => {
  it("runs at once with no layer open", () => {
    state({});
    const after = vi.fn();
    closeTopLayerThen(after);
    expect(after).toHaveBeenCalledOnce();
    expect(go).not.toHaveBeenCalled();
  });

  it("steps back, then runs once the history step has landed", () => {
    vi.useFakeTimers();
    try {
      state({ layers: [card] });
      const after = vi.fn();
      closeTopLayerThen(after);
      expect(go).toHaveBeenCalledWith(-1);
      expect(after).not.toHaveBeenCalled();
      dispatchEvent(new PopStateEvent("popstate"));
      vi.runAllTimers();
      expect(after).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("moveLayersToRegion", () => {
  it("moves every content layer to the new server in place, the top one in the address bar", () => {
    const twCard: LayerEntry = { id: "card", key: "b", href: "/card/tw/1" };
    const twSong: LayerEntry = { id: "song", key: "c", href: "/music/tw/2?d=master" };
    state({ base: "http://localhost/library", layers: [twCard, twSong, settings] });
    expect(moveLayersToRegion("tw", "en")).toBe(true);
    expect(nav).toHaveBeenCalledWith("/music/en/2?d=master", {
      state: {
        base: "http://localhost/library",
        layers: [
          { ...twCard, href: "/card/en/1" },
          { ...twSong, href: "/music/en/2?d=master" },
          settings
        ]
      },
      shallow: true,
      replace: true,
      persistState: true
    });
  });

  it("does nothing when no layer names the old server", () => {
    state({ layers: [card, settings] });
    expect(moveLayersToRegion("tw", "en")).toBe(false);
    expect(nav).not.toHaveBeenCalled();
  });
});
