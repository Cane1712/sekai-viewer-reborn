// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SYNC_BASE_KEY, legacyStorageKey, type LocalRow, type StoredRow } from "./local-db.js";

const env = vi.hoisted(() => ({ browser: true }));
const db = vi.hoisted(() => ({
  open: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
  synced: vi.fn()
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
  writeRows: db.write,
  writeSynced: db.synced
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
const loadedWith = async (rows: StoredRow[] = []): Promise<LocalStore> => {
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
  db.synced.mockReset().mockResolvedValue(true);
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
      row("accounts", { en: { crystals: 500 }, mars: { owned: [1] } }),
      { key: "mystery" as never, value: [9], updatedAt: 1 }
    ]);
    expect(store.data.oshi).toEqual([3, 1]);
    expect(store.data.favoriteSongs).toEqual([]);
    expect(store.data.accounts.en?.crystals).toBe(500);
    expect(Object.keys(store.data.accounts)).toEqual(["en"]);
    expect("mystery" in store.data).toBe(false);
    expect(db.write).not.toHaveBeenCalled();
  });

  it("moves what localStorage held into the empty database, then drops it there", async () => {
    localStorage.setItem(legacyStorageKey("oshi"), "[4,2]");
    localStorage.setItem(legacyStorageKey("accounts"), '{"jp":{"owned":[10]}}');
    const store = await loadedWith([]);
    expect(db.write).toHaveBeenCalledTimes(1);
    const written = db.write.mock.calls[0]?.[1] as LocalRow[];
    expect(written.map((r) => r.key).sort()).toEqual(["accounts", "oshi"]);
    expect(localStorage.getItem(legacyStorageKey("oshi"))).toBeNull();
    expect(localStorage.getItem(legacyStorageKey("accounts"))).toBeNull();
    expect(store.data.oshi).toEqual([4, 2]);
    expect(store.account("jp").data.owned).toEqual([10]);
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

describe("stamps for the account sync", () => {
  it("keeps each row's time and stamps a change with the time it is made", async () => {
    const store = await loadedWith([row("oshi", [1], 50), row("compare", [2], Number.NaN)]);
    expect(store.stampOf("oshi")).toBe(50);
    expect(store.stampOf("compare")).toBe(0);
    vi.spyOn(Date, "now").mockReturnValue(900);
    store.toggleOshi(3);
    expect(store.stampOf("oshi")).toBe(900);
  });

  it("tells change listeners about this tab's changes only, until they unsubscribe", async () => {
    const store = await loadedWith();
    const listener = vi.fn();
    const stop = store.onChange(listener);
    store.toggleFavoriteSong(4);
    expect(listener).toHaveBeenCalledWith("favoriteSongs");
    FakeChannel.instances[0]?.onmessage?.({
      data: { key: "oshi", value: [7], updatedAt: 70 }
    });
    expect(store.stampOf("oshi")).toBe(70);
    await store.applySynced({ compare: { value: [9], updatedAt: 80 } }, null, null);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    store.toggleFavoriteSong(5);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("takes synced values checked, saved with their base and announced with their stamps", async () => {
    const store = await loadedWith();
    const take = (value: unknown, updatedAt: number, base: unknown) =>
      store.applySynced({ favoriteCards: { value, updatedAt } }, base, "old");
    expect((await take([1, "x", 2], 321, null)).state).toBe("saved");
    expect(store.data.favoriteCards).toEqual([]);
    const saved = await take([1, 2], 322, { sub: "u1" });
    expect(store.data.favoriteCards).toEqual([1, 2]);
    expect(store.stampOf("favoriteCards")).toBe(322);
    expect(db.synced).toHaveBeenLastCalledWith(
      fakeDb,
      [{ key: "favoriteCards", value: [1, 2], updatedAt: 322 }],
      { key: SYNC_BASE_KEY, value: { sub: "u1" }, mark: saved.mark },
      "old"
    );
    expect(FakeChannel.instances[0]?.postMessage).toHaveBeenLastCalledWith({
      key: "favoriteCards",
      value: [1, 2],
      updatedAt: 322
    });
  });

  it("only holds a synced value in memory before the data is read", async () => {
    db.open.mockReturnValue(new Promise(() => {}));
    const store = await fresh();
    store.load();
    const saved = await store.applySynced({ oshi: { value: [4], updatedAt: 10 } }, null, "m");
    expect(saved).toEqual({ state: "failed", mark: "m" });
    expect(store.data.oshi).toEqual([4]);
    expect(db.write).not.toHaveBeenCalled();
  });

  it("saves a change it could not save before together with the next base", async () => {
    const store = await loadedWith();
    db.write.mockRejectedValueOnce(new Error("quota"));
    store.toggleFavoriteCard(2);
    await vi.waitFor(() => expect(db.write).toHaveBeenCalledTimes(1));
    db.synced.mockRejectedValueOnce(new Error("quota"));
    expect(await store.applySynced({}, { sub: "u1" }, "m")).toEqual({ state: "failed", mark: "m" });
    await store.applySynced({}, { sub: "u1" }, "m");
    expect(db.synced.mock.calls[1]?.[1]).toEqual([
      expect.objectContaining({ key: "favoriteCards", value: [2] })
    ]);
    await store.applySynced({}, { sub: "u1" }, "m");
    expect(db.synced.mock.calls[2]?.[1]).toEqual([]);
  });

  it("goes back to what is saved when another tab wrote the base first", async () => {
    const store = await loadedWith([row("oshi", [1], 5)]);
    db.synced.mockResolvedValueOnce(false);
    db.read.mockResolvedValue([row("oshi", [], 9)]);
    const saved = await store.applySynced({ oshi: { value: [1, 2], updatedAt: 7 } }, {}, "m");
    expect(saved).toEqual({ state: "stale", mark: "m" });
    expect(store.data.oshi).toEqual([]);
  });

  it("clears the data and the base in one write, and forgets a base it could not clear", async () => {
    const saved = [row("oshi", [1], 5), { key: SYNC_BASE_KEY, value: { sub: "u1" }, mark: "m" }];
    const store = await loadedWith(saved as StoredRow[]);
    const listener = vi.fn();
    store.onChange(listener);
    db.write.mockRejectedValueOnce(new Error("quota"));
    store.clear();
    expect(db.write).toHaveBeenCalledTimes(1);
    const written = db.write.mock.calls[0]?.[1] as StoredRow[];
    expect(written.at(-1)).toMatchObject({ key: SYNC_BASE_KEY, value: null });
    expect(written).toContainEqual(expect.objectContaining({ key: "oshi", value: [] }));
    expect(listener).toHaveBeenCalledWith("oshi");
    expect(await store.readSyncBase()).toEqual({ base: null, mark: "m" });
    expect(store.data.oshi).toEqual([]);
    await store.applySynced({}, { sub: "u1" }, "m");
    expect((await store.readSyncBase()).base).toEqual({ sub: "u1" });
  });

  it("opens the database again when it closed, and does without when it cannot", async () => {
    const store = await loadedWith([row("oshi", [1], 5)]);
    db.read.mockRejectedValueOnce(new Error("closed"));
    db.read.mockResolvedValueOnce([{ key: SYNC_BASE_KEY, value: { sub: "u1" }, mark: "m" }]);
    expect(await store.readSyncBase()).toEqual({ base: { sub: "u1" }, mark: "m" });
    expect(db.open).toHaveBeenCalledTimes(2);
    db.read.mockRejectedValue(new Error("closed"));
    expect(await store.readSyncBase()).toEqual({ base: null, mark: null });
    db.open.mockResolvedValue(null);
    expect(await store.readSyncBase()).toEqual({ base: null, mark: null });
    expect(store.data.oshi).toEqual([1]);
  });

  it("takes what other tabs saved when it is shown again", async () => {
    const store = await loadedWith([row("oshi", [1], 5)]);
    db.read.mockResolvedValue([row("oshi", [1, 2], 6)]);
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(store.data.oshi).toEqual([1, 2]));
    db.read.mockResolvedValue([row("oshi", [3], 7)]);
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    await vi.waitFor(() => expect(store.data.oshi).toEqual([3]));
  });

  it("reads the base with what other tabs saved, keeping changes not saved yet", async () => {
    const store = await loadedWith([row("oshi", [1], 5), row("compare", [2], 5)]);
    const compare = store.data.compare;
    // Another tab's change this tab was not told about, and one of its own still being saved.
    db.read.mockResolvedValue([
      row("oshi", [1, 9], 8),
      row("compare", [2], 5),
      row("favoriteSongs", [3], 6),
      { key: SYNC_BASE_KEY, value: { sub: "u1" }, mark: "m" }
    ]);
    let saved = (): void => {};
    db.write.mockReturnValueOnce(new Promise<void>((resolve) => (saved = resolve)));
    store.toggleFavoriteSong(4);
    expect(await store.readSyncBase()).toEqual({ base: { sub: "u1" }, mark: "m" });
    expect(store.data.oshi).toEqual([1, 9]);
    expect(store.stampOf("oshi")).toBe(8);
    expect(store.data.compare).toBe(compare);
    expect(store.data.favoriteSongs).toEqual([4]);
    saved();
    await Promise.resolve();
    await vi.waitFor(async () => {
      await store.readSyncBase();
      expect(store.data.favoriteSongs).toEqual([3]);
    });
    db.read.mockResolvedValue([]);
    expect(await store.readSyncBase()).toEqual({ base: null, mark: null });
  });

  it("keeps the base for the visit where there is no database", async () => {
    const store = await loadedWithoutDb();
    expect((await store.readSyncBase()).base).toBeNull();
    const saved = await store.applySynced(
      { oshi: { value: [4], updatedAt: 10 } },
      { sub: "u1" },
      null
    );
    expect(await store.readSyncBase()).toEqual({ base: { sub: "u1" }, mark: saved.mark });
    expect(localStorage.getItem(legacyStorageKey("oshi"))).toBe("[4]");
    expect(localStorage.getItem(`neo_${SYNC_BASE_KEY}`)).toBeNull();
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
    // Only once it is saved: a tab told earlier could still read the old row.
    expect(FakeChannel.instances[0]?.postMessage).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(FakeChannel.instances[0]?.postMessage).toHaveBeenCalledWith({
        key: "oshi",
        value: [5],
        updatedAt: 1234
      })
    );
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
    channel?.onmessage?.({ data: { key: "favoriteSongs", value: [4, 6] } });
    expect(store.data.favoriteSongs).toEqual([4, 6]);
    channel?.onmessage?.({ data: { key: "favoriteSongs", value: "junk" } });
    expect(store.data.favoriteSongs).toEqual([]);
    channel?.onmessage?.({ data: { key: "accounts", value: { en: { owned: [2] } } } });
    expect(store.account("en").data.owned).toEqual([2]);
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
    store.account("jp").toggleWanted(4);
    expect(store.account("jp").data.wanted).toEqual([4]);
  });
});

describe("changes made before the data is read", () => {
  it("are made again on top of it once it is", async () => {
    let open: (value: IDBDatabase) => void = () => {};
    db.open.mockReturnValue(new Promise<IDBDatabase>((resolve) => (open = resolve)));
    db.read.mockResolvedValue([row("oshi", [1]), row("accounts", { jp: { owned: [8] } })]);
    const store = await fresh();
    store.load();
    store.set("oshi", [2]);
    store.viewed({ kind: "event", href: "/e/1", title: "Event" });
    expect(store.loaded).toBe(false);
    expect(db.write).not.toHaveBeenCalled();
    open(fakeDb);
    await vi.waitFor(() => expect(store.loaded).toBe(true));
    expect(store.data.oshi).toEqual([2]);
    expect(store.account("jp").data.owned).toEqual([8]);
    expect(store.data.viewed.map((v) => v.href)).toEqual(["/e/1"]);
    const keys = db.write.mock.calls.map((call) => (call[1] as LocalRow[])[0]?.key);
    expect(keys).toEqual(["oshi", "viewed"]);
  });

  it("change an account on top of what was read, keeping the other servers", async () => {
    let open: (value: IDBDatabase) => void = () => {};
    db.open.mockReturnValue(new Promise<IDBDatabase>((resolve) => (open = resolve)));
    db.read.mockResolvedValue([
      row("accounts", {
        jp: { owned: [8], clears: { "1/master": { mark: 3, updatedAt: 5 } }, crystals: 300 },
        en: { owned: [9] }
      })
    ]);
    const store = await fresh();
    store.load();
    const jp = store.account("jp");
    jp.toggleOwned(1);
    jp.toggleWanted(4);
    expect(db.write).not.toHaveBeenCalled();
    open(fakeDb);
    await vi.waitFor(() => expect(store.loaded).toBe(true));
    expect(jp.data.owned).toEqual([8, 1]);
    expect(jp.data.wanted).toEqual([4]);
    expect(jp.data.crystals).toBe(300);
    expect(jp.data.clears["1/master"]?.mark).toBe(3);
    expect(store.account("en").data.owned).toEqual([9]);
  });

  it("are not saved when they say not to", async () => {
    let open: (value: IDBDatabase) => void = () => {};
    db.open.mockReturnValue(new Promise<IDBDatabase>((resolve) => (open = resolve)));
    db.read.mockResolvedValue([]);
    const store = await fresh();
    store.load();
    store.set("compare", [5], false);
    open(fakeDb);
    await vi.waitFor(() => expect(store.loaded).toBe(true));
    expect(db.write).not.toHaveBeenCalled();
  });
});

describe("the lists", () => {
  it("toggle oshi and favorites", async () => {
    const store = await loadedWith();
    store.toggleOshi(1);
    store.toggleFavoriteCard(2);
    store.toggleFavoriteSong(3);
    store.toggleFavoriteStory("event/1/2");
    expect([
      store.isOshi(1),
      store.isFavoriteCard(2),
      store.isFavoriteSong(3),
      store.isFavoriteStory("event/1/2")
    ]).toEqual([true, true, true, true]);
    store.toggleOshi(1);
    store.toggleFavoriteStory("event/1/2");
    expect(store.isOshi(1)).toBe(false);
    expect(store.isFavoriteStory("event/1/2")).toBe(false);
  });

  it("owned: toggling off forgets when the card was added, adding returns the new ones", async () => {
    const account = (await loadedWith()).account("jp");
    expect(account.addOwned([1, 2], 100)).toBe(2);
    expect(account.addOwned([2, 3], 200)).toBe(1);
    expect(account.addOwned([1, 2, 3], 300)).toBe(0);
    expect(account.data.owned).toEqual([1, 2, 3]);
    expect(account.data.ownedAddedAt).toEqual({ 1: 100, 2: 100, 3: 200 });
    account.toggleOwned(2);
    expect(account.isOwned(2)).toBe(false);
    expect(account.data.ownedAddedAt).toEqual({ 1: 100, 3: 200 });
    // Owned without an added time: only the list changes.
    account.toggleOwned(9);
    expect(account.isOwned(9)).toBe(true);
    account.toggleOwned(9);
    expect(account.data.ownedAddedAt).toEqual({ 1: 100, 3: 200 });
  });

  it("wanted toggles on the server's account", async () => {
    const account = (await loadedWith()).account("kr");
    account.toggleWanted(4);
    expect(account.isWanted(4)).toBe(true);
    account.toggleWanted(4);
    expect(account.isWanted(4)).toBe(false);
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
    const store = (await loadedWith()).account("jp");
    vi.spyOn(Date, "now").mockReturnValue(777);
    expect(store.cardDetail(5)).toBeNull();
    const detail = { level: 60, trained: true, masterRank: 2, skillLevel: 4, sideStories: 1 };
    store.setCardDetail(5, detail);
    expect(store.cardDetail(5)).toEqual({ ...detail, updatedAt: 777 });
  });

  it("cycles a clear mark none, Clear, FC, AP, none", async () => {
    const store = (await loadedWith()).account("jp");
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
    const store = (await loadedWith()).account("jp");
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

describe("accounts per server", () => {
  it("keep what is owned on one server off the others", async () => {
    const store = await loadedWith();
    store.account("en").toggleOwned(5);
    expect(store.account("en").isOwned(5)).toBe(true);
    expect(store.account("jp").isOwned(5)).toBe(false);
    expect(Object.keys(store.data.accounts)).toEqual(["en"]);
    store.account("jp").setCrystals(10);
    store.account("jp").toggleWanted(2);
    expect(store.account("en").data.crystals).toBeNull();
    expect(store.account("en").isWanted(2)).toBe(false);
  });

  it("is the same Account for the same server, and an empty one before any change", async () => {
    const store = await loadedWith();
    expect(store.account("tw")).toBe(store.account("tw"));
    expect(store.account("tw")).not.toBe(store.account("kr"));
    expect(store.account("tw").region).toBe("tw");
    const empty = store.account("tw").data;
    expect(empty.owned).toEqual([]);
    expect(empty.crystals).toBeNull();
    expect(Object.isFrozen(empty)).toBe(true);
    expect(store.data.accounts.tw).toBeUndefined();
  });

  it("saves the accounts row and tells the other tabs", async () => {
    const store = await loadedWith();
    vi.spyOn(Date, "now").mockReturnValue(9);
    store.account("en").toggleOwned(5);
    const written = (db.write.mock.calls[0]?.[1] as LocalRow[])[0];
    expect(written?.key).toBe("accounts");
    expect(written?.value).toMatchObject({ en: { owned: [5] } });
    await vi.waitFor(() => expect(FakeChannel.instances[0]?.postMessage).toHaveBeenCalled());
    expect(FakeChannel.instances[0]?.postMessage).toHaveBeenCalledWith({
      key: "accounts",
      value: expect.objectContaining({ en: expect.objectContaining({ owned: [5] }) }),
      updatedAt: expect.any(Number)
    });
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
      row("accounts", { jp: { owned: [5, 6, 7] }, en: { owned: [1] } }),
      row("reading", {
        "a/1": { line: 3, total: 3, read: true, at: 1 },
        "a/2": { line: 1, total: 3, read: false, at: 1 }
      })
    ]);
    expect(store.counts).toEqual({ oshi: 2, favorites: 4, owned: 4, read: 1 });
  });

  it("merges a backup into what is here and saves each key", async () => {
    const store = await loadedWith([row("oshi", [1])]);
    store.merge({ data: { oshi: [2], accounts: { kr: { owned: [9], crystals: 40 } } } });
    expect(store.data.oshi).toEqual([1, 2]);
    expect(store.account("kr").data.owned).toEqual([9]);
    expect(store.account("kr").data.crystals).toBe(40);
    expect(store.account("jp").data.owned).toEqual([]);
    const keys = db.write.mock.calls.map((call) => (call[1] as LocalRow[])[0]?.key);
    expect(keys).toContain("oshi");
    expect(keys).toContain("accounts");
  });

  it("clears everything it keeps", async () => {
    const store = await loadedWith([row("oshi", [1]), row("accounts", { jp: { crystals: 5 } })]);
    db.write.mockClear();
    store.clear();
    expect(store.data.oshi).toEqual([]);
    expect(store.data.accounts).toEqual({});
    expect(store.account("jp").data.crystals).toBeNull();
    const cleared = db.write.mock.calls[0]?.[1] as StoredRow[];
    expect(cleared[0]).toMatchObject({ key: "oshi", value: [] });
  });
});

describe("onAccountAdd", () => {
  it("names the server and what happened when a card is marked owned or wanted or a song gets its first mark", async () => {
    const store = await loadedWith([row("accounts", { tw: { owned: [8] } })]);
    const added = vi.fn();
    const stop = store.onAccountAdd(added);
    const tw = store.account("tw");
    tw.toggleOwned(8); // taken out: nothing added
    tw.toggleOwned(9);
    tw.toggleWanted(4);
    tw.toggleWanted(4); // taken out again
    tw.cycleClear(1, "master");
    tw.cycleClear(1, "master"); // Clear → FC: not a first mark
    expect(tw.addOwned([9, 10])).toBe(1);
    expect(added.mock.calls).toEqual([
      ["tw", "owned"],
      ["tw", "wanted"],
      ["tw", "clear"],
      ["tw", "owned"]
    ]);
    stop();
    store.account("en").toggleOwned(1);
    expect(added).toHaveBeenCalledTimes(4);
  });
});
