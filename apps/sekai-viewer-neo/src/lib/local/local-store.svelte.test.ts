// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { legacyStorageKey, type LocalRow } from "./local-db.js";

const env = vi.hoisted(() => ({ browser: true }));
const db = vi.hoisted(() => ({
  open: vi.fn(),
  read: vi.fn(),
  write: vi.fn()
}));

vi.mock("$app/env", () => ({
  get browser() {
    return env.browser;
  },
  dev: false
}));
vi.mock("./local-db.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./local-db.js")>()),
  openLocalDb: db.open,
  readRows: db.read,
  writeRows: db.write
}));

type LocalStore = (typeof import("./local-store.svelte.js"))["local"];

const fakeDb = { close: vi.fn() } as unknown as IDBDatabase;

class FakeChannel {
  static instances: FakeChannel[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  postMessage = vi.fn();
  constructor(readonly name: string) {
    FakeChannel.instances.push(this);
  }
}

const fresh = async (): Promise<LocalStore> => {
  vi.resetModules();
  return (await import("./local-store.svelte.js")).local;
};

/** A store that has read `rows` from a working database. */
const loadedWith = async (rows: LocalRow[] = []): Promise<LocalStore> => {
  db.open.mockResolvedValue(fakeDb);
  db.read.mockResolvedValue(rows);
  const store = await fresh();
  store.load();
  await vi.waitFor(() => expect(store.loaded).toBe(true));
  return store;
};

/** A store whose IndexedDB is unavailable, so it keeps its data in localStorage. */
const loadedWithoutDb = async (): Promise<LocalStore> => {
  db.open.mockResolvedValue(null);
  const store = await fresh();
  store.load();
  await vi.waitFor(() => expect(store.loaded).toBe(true));
  return store;
};

const row = (key: LocalRow["key"], value: unknown, updatedAt = 1): LocalRow => ({
  key,
  value,
  updatedAt
});

beforeEach(() => {
  env.browser = true;
  db.open.mockReset();
  db.read.mockReset();
  db.write.mockReset().mockResolvedValue(undefined);
  vi.mocked(fakeDb.close).mockReset();
  FakeChannel.instances = [];
  vi.stubGlobal("BroadcastChannel", FakeChannel);
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("loading", () => {
  it("reads nothing on the server", async () => {
    env.browser = false;
    const store = await fresh();
    store.load();
    await Promise.resolve();
    expect(db.open).not.toHaveBeenCalled();
    expect(store.loaded).toBe(false);
    store.toggleOshi(3);
    expect(store.data.oshi).toEqual([3]);
    expect(db.write).not.toHaveBeenCalled();
    store.viewed({ kind: "card", href: "/c/1", title: "One" });
    expect(store.data.viewed).toHaveLength(1);
  });

  it("opens the database once however often load is called", async () => {
    const store = await loadedWith();
    store.load();
    store.load();
    expect(db.open).toHaveBeenCalledTimes(1);
  });

  it("takes the stored rows, checked, and ignores keys it does not know", async () => {
    const store = await loadedWith([
      row("oshi", [3, 1]),
      row("favoriteSongs", "not a list"),
      row("crystals", 500),
      { key: "mystery" as never, value: [9], updatedAt: 1 }
    ]);
    expect(store.data.oshi).toEqual([3, 1]);
    expect(store.data.favoriteSongs).toEqual([]);
    expect(store.data.crystals).toBe(500);
    expect("mystery" in store.data).toBe(false);
    expect(db.write).not.toHaveBeenCalled();
  });

  it("moves what localStorage held into the empty database, then drops it there", async () => {
    localStorage.setItem(legacyStorageKey("oshi"), "[4,2]");
    localStorage.setItem(legacyStorageKey("owned"), "[10]");
    const store = await loadedWith([]);
    expect(db.write).toHaveBeenCalledTimes(1);
    const written = db.write.mock.calls[0]?.[1] as LocalRow[];
    expect(written.map((r) => [r.key, r.value]).sort()).toEqual([
      ["oshi", [4, 2]],
      ["owned", [10]]
    ]);
    expect(localStorage.getItem(legacyStorageKey("oshi"))).toBeNull();
    expect(localStorage.getItem(legacyStorageKey("owned"))).toBeNull();
    expect(store.data.oshi).toEqual([4, 2]);
    expect(store.data.owned).toEqual([10]);
  });

  it("writes nothing when the database and localStorage are both empty", async () => {
    const store = await loadedWith([]);
    expect(db.write).not.toHaveBeenCalled();
    expect(store.data.oshi).toEqual([]);
  });

  it("falls back to localStorage when the database cannot be read", async () => {
    localStorage.setItem(legacyStorageKey("oshi"), "[7]");
    db.open.mockResolvedValue(fakeDb);
    db.read.mockRejectedValue(new Error("broken"));
    const store = await fresh();
    store.load();
    await vi.waitFor(() => expect(store.loaded).toBe(true));
    expect(fakeDb.close).toHaveBeenCalled();
    expect(store.data.oshi).toEqual([7]);
    store.toggleOshi(8);
    expect(db.write).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(legacyStorageKey("oshi")) ?? "null")).toEqual([7, 8]);
  });

  it("starts empty where neither the database nor localStorage is there", async () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("blocked");
    });
    db.open.mockResolvedValue(null);
    const store = await fresh();
    store.load();
    await vi.waitFor(() => expect(store.loaded).toBe(true));
    store.toggleOshi(1);
    expect(store.data.oshi).toEqual([1]);
  });
});

describe("saving to IndexedDB", () => {
  it("writes the changed key as plain data and tells the other tabs", async () => {
    const store = await loadedWith();
    vi.spyOn(Date, "now").mockReturnValue(1234);
    store.toggleOshi(5);
    expect(db.write).toHaveBeenCalledTimes(1);
    expect(db.write).toHaveBeenCalledWith(fakeDb, [{ key: "oshi", value: [5], updatedAt: 1234 }]);
    const written = (db.write.mock.calls[0]?.[1] as LocalRow[])[0]?.value;
    expect(written).not.toBe(store.data.oshi);
    expect(FakeChannel.instances).toHaveLength(1);
    expect(FakeChannel.instances[0]?.name).toBe("neo_local");
    expect(FakeChannel.instances[0]?.postMessage).toHaveBeenCalledWith({
      key: "oshi",
      value: [5]
    });
  });

  it("keeps the change for this visit when a write fails or the database has closed", async () => {
    const store = await loadedWith();
    db.write.mockRejectedValueOnce(new Error("quota"));
    store.toggleOshi(1);
    db.write.mockImplementationOnce(() => {
      throw new Error("closed");
    });
    store.toggleOshi(2);
    await Promise.resolve();
    expect(store.data.oshi).toEqual([1, 2]);
  });

  it("applies what another tab announces without saving or announcing it again", async () => {
    const store = await loadedWith();
    const channel = FakeChannel.instances[0];
    channel?.onmessage?.({ data: { key: "owned", value: [4, 6] } });
    expect(store.data.owned).toEqual([4, 6]);
    channel?.onmessage?.({ data: { key: "owned", value: "junk" } });
    expect(store.data.owned).toEqual([]);
    channel?.onmessage?.({ data: { key: "mystery", value: [1] } });
    channel?.onmessage?.({ data: null });
    expect(db.write).not.toHaveBeenCalled();
    expect(channel?.postMessage).not.toHaveBeenCalled();
  });

  it("listens to storage events instead when there is no BroadcastChannel", async () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    const store = await loadedWith();
    expect(FakeChannel.instances).toHaveLength(0);
    window.dispatchEvent(
      new StorageEvent("storage", { key: legacyStorageKey("oshi"), newValue: "[2]" })
    );
    expect(store.data.oshi).toEqual([2]);
  });
});

describe("saving to localStorage", () => {
  it("writes each change under its own key and listens to storage events", async () => {
    const store = await loadedWithoutDb();
    expect(FakeChannel.instances).toHaveLength(0);
    store.toggleFavoriteSong(9);
    expect(localStorage.getItem(legacyStorageKey("favoriteSongs"))).toBe("[9]");

    const other = (key: string | null, newValue: string | null): void => {
      window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
    };
    other(legacyStorageKey("oshi"), "[3,4]");
    expect(store.data.oshi).toEqual([3, 4]);
    // Removed in the other tab: back to empty.
    other(legacyStorageKey("oshi"), null);
    expect(store.data.oshi).toEqual([]);
    // Not ours, or not JSON: ignored.
    other("somethingElse", "[1]");
    other(legacyStorageKey("oshi"), "{broken");
    expect(store.data.oshi).toEqual([]);
    // What came from another tab is not written back.
    expect(localStorage.getItem(legacyStorageKey("oshi"))).toBeNull();
  });

  it("keeps the change for this visit when storage refuses it", async () => {
    const store = await loadedWithoutDb();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    store.toggleWanted(4);
    expect(store.data.wanted).toEqual([4]);
  });
});

describe("changes made before the data is read", () => {
  it("are made again on top of it once it is", async () => {
    let open: (value: IDBDatabase) => void = () => {};
    db.open.mockReturnValue(new Promise<IDBDatabase>((resolve) => (open = resolve)));
    db.read.mockResolvedValue([row("oshi", [1]), row("owned", [8])]);
    const store = await fresh();
    store.load();
    store.set("oshi", [2]);
    store.viewed({ kind: "event", href: "/e/1", title: "Event" });
    expect(store.loaded).toBe(false);
    expect(db.write).not.toHaveBeenCalled();
    open(fakeDb);
    await vi.waitFor(() => expect(store.loaded).toBe(true));
    expect(store.data.oshi).toEqual([2]);
    expect(store.data.owned).toEqual([8]);
    expect(store.data.viewed.map((v) => v.href)).toEqual(["/e/1"]);
    const keys = db.write.mock.calls.map((call) => (call[1] as LocalRow[])[0]?.key);
    expect(keys).toEqual(["oshi", "viewed"]);
  });

  it("are not saved when they say not to", async () => {
    let open: (value: IDBDatabase) => void = () => {};
    db.open.mockReturnValue(new Promise<IDBDatabase>((resolve) => (open = resolve)));
    db.read.mockResolvedValue([]);
    const store = await fresh();
    store.load();
    store.set("wanted", [5], false);
    open(fakeDb);
    await vi.waitFor(() => expect(store.loaded).toBe(true));
    expect(db.write).not.toHaveBeenCalled();
  });
});

describe("the lists", () => {
  it("toggle oshi, favorites and wanted", async () => {
    const store = await loadedWith();
    store.toggleOshi(1);
    store.toggleFavoriteCard(2);
    store.toggleFavoriteSong(3);
    store.toggleFavoriteStory("event/1/2");
    store.toggleWanted(4);
    expect([
      store.isOshi(1),
      store.isFavoriteCard(2),
      store.isFavoriteSong(3),
      store.isFavoriteStory("event/1/2"),
      store.isWanted(4)
    ]).toEqual([true, true, true, true, true]);
    store.toggleOshi(1);
    store.toggleFavoriteStory("event/1/2");
    expect(store.isOshi(1)).toBe(false);
    expect(store.isFavoriteStory("event/1/2")).toBe(false);
  });

  it("owned: toggling off forgets when the card was added, adding returns the new ones", async () => {
    const store = await loadedWith();
    expect(store.addOwned([1, 2], 100)).toBe(2);
    expect(store.addOwned([2, 3], 200)).toBe(1);
    expect(store.addOwned([1, 2, 3], 300)).toBe(0);
    expect(store.data.owned).toEqual([1, 2, 3]);
    expect(store.data.ownedAddedAt).toEqual({ 1: 100, 2: 100, 3: 200 });
    store.toggleOwned(2);
    expect(store.isOwned(2)).toBe(false);
    expect(store.data.ownedAddedAt).toEqual({ 1: 100, 3: 200 });
    // Owned without an added time: only the list changes.
    store.toggleOwned(9);
    expect(store.isOwned(9)).toBe(true);
    store.toggleOwned(9);
    expect(store.data.ownedAddedAt).toEqual({ 1: 100, 3: 200 });
  });

  it("compare keeps the newest three and can be cleared", async () => {
    const store = await loadedWith();
    for (const id of [1, 2, 3, 4]) store.toggleCompare(id);
    expect(store.data.compare).toEqual([2, 3, 4]);
    expect(store.inCompare(1)).toBe(false);
    expect(store.inCompare(4)).toBe(true);
    store.clearCompare();
    expect(store.data.compare).toEqual([]);
  });
});

describe("card details, clears and crystals", () => {
  it("keeps the visitor's copy of a card with its time", async () => {
    const store = await loadedWith();
    vi.spyOn(Date, "now").mockReturnValue(777);
    expect(store.cardDetail(5)).toBeNull();
    const detail = { level: 60, trained: true, masterRank: 2, skillLevel: 4, sideStories: 1 };
    store.setCardDetail(5, detail);
    expect(store.cardDetail(5)).toEqual({ ...detail, updatedAt: 777 });
  });

  it("cycles a clear mark none, Clear, FC, AP, none", async () => {
    const store = await loadedWith();
    vi.spyOn(Date, "now").mockReturnValue(50);
    expect(store.clearMark(7, "master")).toBeNull();
    store.cycleClear(7, "master");
    expect(store.clearMark(7, "master")).toBe(1);
    expect(store.data.clears["7/master"]).toEqual({ mark: 1, updatedAt: 50 });
    store.cycleClear(7, "master");
    expect(store.clearMark(7, "master")).toBe(2);
    store.cycleClear(7, "master");
    expect(store.clearMark(7, "master")).toBe(3);
    store.cycleClear(7, "master");
    expect(store.clearMark(7, "master")).toBeNull();
    expect(store.data.clears).toEqual({});
  });

  it("keeps crystals whole and within bounds, or none", async () => {
    const store = await loadedWith();
    store.setCrystals(12.9);
    expect(store.data.crystals).toBe(12);
    store.setCrystals(-5);
    expect(store.data.crystals).toBe(0);
    store.setCrystals(99_999_999);
    expect(store.data.crystals).toBe(9_999_999);
    store.setCrystals(Number.NaN);
    expect(store.data.crystals).toBeNull();
    store.setCrystals(30);
    store.setCrystals(null);
    expect(store.data.crystals).toBeNull();
  });
});

describe("history, counts, merge and clear", () => {
  it("records views newest first without a repeat", async () => {
    const store = await loadedWith();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(10);
    store.viewed({ kind: "card", href: "/c/1", title: "One" });
    vi.setSystemTime(20);
    store.viewed({ kind: "song", href: "/s/2", title: "Two" });
    vi.setSystemTime(30);
    store.viewed({ kind: "card", href: "/c/1", title: "One" });
    expect(store.data.viewed.map((v) => [v.href, v.at])).toEqual([
      ["/c/1", 30],
      ["/s/2", 20]
    ]);
  });

  it("counts what is kept", async () => {
    const store = await loadedWith([
      row("oshi", [1, 2]),
      row("favoriteCards", [1]),
      row("favoriteSongs", [2, 3]),
      row("favoriteStories", ["a/1"]),
      row("owned", [5, 6, 7]),
      row("reading", {
        "a/1": { line: 3, total: 3, read: true, at: 1 },
        "a/2": { line: 1, total: 3, read: false, at: 1 }
      })
    ]);
    expect(store.counts).toEqual({ oshi: 2, favorites: 4, owned: 3, read: 1 });
  });

  it("merges a backup into what is here and saves each key", async () => {
    const store = await loadedWith([row("oshi", [1])]);
    store.merge({ data: { oshi: [2], owned: [9], crystals: 40 } });
    expect(store.data.oshi).toEqual([1, 2]);
    expect(store.data.owned).toEqual([9]);
    expect(store.data.crystals).toBe(40);
    const keys = db.write.mock.calls.map((call) => (call[1] as LocalRow[])[0]?.key);
    expect(keys).toContain("oshi");
    expect(keys).toContain("crystals");
  });

  it("clears everything it keeps", async () => {
    const store = await loadedWith([row("oshi", [1]), row("crystals", 5)]);
    db.write.mockClear();
    store.clear();
    expect(store.data.oshi).toEqual([]);
    expect(store.data.crystals).toBeNull();
    const cleared = db.write.mock.calls.find(
      (call) => (call[1] as LocalRow[])[0]?.key === "oshi"
    )?.[1] as LocalRow[];
    expect(cleared[0]?.value).toEqual([]);
  });
});
