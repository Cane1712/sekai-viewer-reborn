import { describe, expect, it } from "vitest";
import {
  contentLayerFor,
  hrefOnRegion,
  layerTitleKey,
  readLayerStack,
  stackAfterLoad,
  stackOnRegion,
  stackWithLayer,
  stepsBackTo,
  type LayerEntry
} from "./layers.js";

const settings: LayerEntry = { id: "settings", key: "a" };
const shortcuts: LayerEntry = { id: "shortcuts", key: "b" };

describe("stackWithLayer", () => {
  it("puts a new layer on top", () => {
    expect(stackWithLayer([settings], "shortcuts", "b")).toEqual([settings, shortcuts]);
  });

  it("does nothing when the layer is on top already", () => {
    expect(stackWithLayer([settings, shortcuts], "shortcuts", "c")).toBeNull();
  });

  it("brings an open layer back to the top by closing the ones above it", () => {
    expect(stackWithLayer([settings, shortcuts], "settings", "c")).toEqual([settings]);
  });
});

describe("readLayerStack", () => {
  it("is empty without state", () => {
    expect(readLayerStack(undefined)).toEqual([]);
    expect(readLayerStack({})).toEqual([]);
  });

  it("drops entries this release does not know", () => {
    const state = {
      layers: [settings, { id: "gone", key: "x" }, null]
    } as unknown as App.PageState;
    expect(readLayerStack(state)).toEqual([settings]);
  });

  it("keeps a share sheet only with what it shares", () => {
    const share: LayerEntry = {
      id: "share",
      key: "s1",
      share: { title: "Song", url: "https://sekai.best/music/jp/1", image: null }
    };
    const broken = [
      { id: "share", key: "x" },
      { ...share, share: { ...share.share, url: "javascript:void 0" } },
      { id: "settings", key: "s", share: share.share }
    ];
    const state = { layers: [share, ...broken] } as unknown as App.PageState;
    expect(readLayerStack(state)).toEqual([share]);
  });

  it("keeps a news layer only on a game notice page", () => {
    const news: LayerEntry = {
      id: "news",
      key: "n1",
      news: {
        title: "Maintenance",
        url: "https://production-web.sekai.colorfulpalette.org/information/index.html?id=a"
      }
    };
    const broken = [
      { id: "news", key: "x" },
      { ...news, news: { ...news.news, url: "https://evil.example/" } },
      { id: "settings", key: "s", news: news.news }
    ];
    const state = { layers: [news, ...broken] } as unknown as App.PageState;
    expect(readLayerStack(state)).toEqual([news]);
  });

  it("keeps a gallery only with its images", () => {
    const gallery: LayerEntry = {
      id: "gallery",
      key: "g",
      gallery: {
        title: "Card",
        index: 1,
        items: [
          { key: "a", label: "A", sources: ["/a.webp"] },
          { key: "b", label: "B", sources: ["/b.webp", "/b2.webp"] }
        ]
      }
    };
    const broken = [
      { id: "gallery", key: "x" },
      { ...gallery, gallery: { ...gallery.gallery, index: 2 } },
      { ...gallery, gallery: { title: "Card", index: 0, items: [] } },
      { id: "settings", key: "s", gallery: gallery.gallery }
    ];
    const state = { layers: [gallery, ...broken] } as unknown as App.PageState;
    expect(readLayerStack(state)).toEqual([gallery]);
  });
});

describe("stepsBackTo", () => {
  it("counts the layers above the wanted depth", () => {
    expect(stepsBackTo([settings, shortcuts], 0)).toBe(2);
    expect(stepsBackTo([settings, shortcuts], 1)).toBe(1);
    expect(stepsBackTo([settings], 3)).toBe(0);
  });
});

describe("content layers", () => {
  const card1: LayerEntry = { id: "card", key: "c1", href: "/card/jp/1" };
  const event: LayerEntry = { id: "event", key: "e", href: "/event/jp/5?tab=rank" };

  it("knows which layer a path opens", () => {
    expect(contentLayerFor("/card/jp/12")).toBe("card");
    expect(contentLayerFor("/gacha/tw/3/pool")).toBe("gachaPool");
    expect(contentLayerFor("/gacha/tw/3")).toBe("gacha");
    expect(contentLayerFor("/story/jp/event/12-3")).toBe("reader");
    expect(contentLayerFor("/player")).toBe("player");
    expect(contentLayerFor("/library")).toBeNull();
    expect(contentLayerFor("/card/jp/x")).toBeNull();
  });

  it("stacks content layers by URL, so two cards stack", () => {
    expect(stackWithLayer([card1], "card", "c2", "/card/jp/2")).toEqual([
      card1,
      { id: "card", key: "c2", href: "/card/jp/2" }
    ]);
    expect(stackWithLayer([card1, event], "card", "c3", "/card/jp/1")).toEqual([card1]);
    expect(stackWithLayer([card1, event], "event", "x", "/event/jp/5?tab=rank")).toBeNull();
  });

  it("keeps only the layers above the page a reload renders", () => {
    expect(stackAfterLoad([card1, event, settings])).toEqual([settings]);
    expect(stackAfterLoad([settings])).toEqual([settings]);
    expect(stackAfterLoad([card1])).toEqual([]);
  });
});

describe("layerTitleKey", () => {
  it("names a Virtual Live MC part Virtual Live, other stories Story", () => {
    expect(layerTitleKey("reader", "/story/jp/live/1-1")).toBe("layer.virtualLive");
    expect(layerTitleKey("reader", "/story/jp/event/150")).toBe("layer.reader");
    expect(layerTitleKey("reader")).toBe("layer.reader");
    expect(layerTitleKey("card", "/card/jp/1")).toBe("layer.card");
  });
});

describe("hrefOnRegion and stackOnRegion", () => {
  it("moves the server segment of a content layer's path, keeping its query", () => {
    expect(hrefOnRegion("/card/tw/1?tab=story", "tw", "en")).toBe("/card/en/1?tab=story");
    expect(hrefOnRegion("/mysekai/material/tw/3", "tw", "en")).toBe("/mysekai/material/en/3");
    expect(hrefOnRegion("/story/tw/event/12-3", "tw", "kr")).toBe("/story/kr/event/12-3");
  });

  it("leaves a path naming another server, or none, alone", () => {
    expect(hrefOnRegion("/card/jp/1", "tw", "en")).toBe("/card/jp/1");
    expect(hrefOnRegion("/model/character-21", "tw", "en")).toBe("/model/character-21");
  });

  it("moves only content layers, keeping their keys", () => {
    const card: LayerEntry = { id: "card", key: "c", href: "/card/tw/1" };
    expect(stackOnRegion([card, settings], "tw", "en")).toEqual([
      { id: "card", key: "c", href: "/card/en/1" },
      settings
    ]);
  });
});

describe("readLayerStack with the add-server sheet", () => {
  it("keeps it only with a valid server", () => {
    const state = {
      layers: [
        { id: "addServer", key: "x", region: "tw" },
        { id: "addServer", key: "y" },
        { id: "settings", key: "z", region: "tw" }
      ]
    } as unknown as App.PageState;
    expect(readLayerStack(state)).toEqual([{ id: "addServer", key: "x", region: "tw" }]);
  });

  it("keeps an owned sheet only with its server and a card", () => {
    const state = {
      layers: [
        { id: "ownCard", key: "a", region: "jp", cardId: 12 },
        { id: "ownCard", key: "b", region: "jp" },
        { id: "ownCard", key: "c", cardId: 12 },
        { id: "ownCard", key: "d", region: "jp", cardId: -1 },
        { id: "settings", key: "e", cardId: 12 }
      ]
    } as unknown as App.PageState;
    expect(readLayerStack(state)).toEqual([{ id: "ownCard", key: "a", region: "jp", cardId: 12 }]);
  });

  it("keeps what was marked only when it is one it knows", () => {
    const state = {
      layers: [
        { id: "addServer", key: "x", region: "tw", addKind: "clear" },
        { id: "addServer", key: "y", region: "tw", addKind: "bogus" }
      ]
    } as unknown as App.PageState;
    expect(readLayerStack(state)).toEqual([
      { id: "addServer", key: "x", region: "tw", addKind: "clear" }
    ]);
  });
});
