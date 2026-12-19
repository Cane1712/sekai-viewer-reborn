import { browser } from "$app/env";
import { untrack } from "svelte";
import {
  MAX_CRYSTALS,
  clearKey,
  emptyLocalData,
  nextClearMark,
  localDataKeys,
  mergeBackup,
  parseStored,
  pushViewed,
  toggle,
  toggleCompare,
  type CardDetail,
  type ClearMark,
  type LocalData,
  type Viewed
} from "./local-data.js";
import {
  legacyRows,
  legacyStorageKey,
  openLocalDb,
  readRows,
  writeRows,
  type LocalRow
} from "./local-db.js";

const CHANNEL = "neo_local";

/** localStorage, or null where reading it throws (blocked storage). */
const webStorage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/**
 * The visitor's local data, reactive and saved on every change: to IndexedDB (`local-db.ts`), or
 * to localStorage where IndexedDB cannot be opened. Empty on the server and until `load()` has
 * read it in the browser (`loaded`). Other tabs hear each change (BroadcastChannel, or the
 * storage event in the localStorage fallback).
 */
class LocalStore {
  data: LocalData = $state(emptyLocalData());
  loaded = $state(false);
  #started = false;
  #db: IDBDatabase | null = null;
  #channel: BroadcastChannel | null = null;
  /** Changes made before the data was read, made again on top of it once it is. */
  #early: (() => void)[] = [];

  load(): void {
    if (!browser || this.#started) return;
    this.#started = true;
    void this.#open();
  }

  async #open(): Promise<void> {
    const storage = webStorage();
    const db = await openLocalDb();
    let rows: LocalRow[] = [];
    if (db) {
      try {
        rows = await readRows(db);
        if (rows.length === 0 && storage) {
          // First load since IndexedDB: move what localStorage held, then drop it there.
          const legacy = legacyRows(storage, localDataKeys, Date.now());
          if (legacy.length > 0) {
            await writeRows(db, legacy);
            for (const row of legacy) storage.removeItem(legacyStorageKey(row.key));
          }
          rows = legacy;
        }
        this.#db = db;
      } catch {
        db.close();
      }
    }
    if (!this.#db && storage) rows = legacyRows(storage, localDataKeys, Date.now());

    const next = emptyLocalData();
    for (const row of rows) {
      if (localDataKeys.includes(row.key))
        (next as Record<string, unknown>)[row.key] = parseStored(row.key, row.value);
    }
    this.data = next;
    this.loaded = true;
    this.#listen();
    for (const change of this.#early.splice(0)) change();
  }

  #listen(): void {
    const apply = (key: keyof LocalData, value: unknown): void =>
      this.set(key, parseStored(key, value), false);
    if (this.#db && typeof BroadcastChannel !== "undefined") {
      this.#channel = new BroadcastChannel(CHANNEL);
      this.#channel.onmessage = (event: MessageEvent<{ key?: unknown; value?: unknown }>) => {
        const key = localDataKeys.find((name) => name === event.data?.key);
        if (key) apply(key, event.data.value);
      };
      return;
    }
    window.addEventListener("storage", (event) => {
      const key = localDataKeys.find((name) => legacyStorageKey(name) === event.key);
      if (!key) return;
      try {
        apply(key, event.newValue ? JSON.parse(event.newValue) : null);
      } catch {
        // Ignore a value another tab wrote badly.
      }
    });
  }

  set<K extends keyof LocalData>(key: K, value: LocalData[K], persist = true): void {
    this.data[key] = value;
    if (!persist || !browser) return;
    if (!this.loaded) {
      this.#early.push(() => this.set(key, value));
      return;
    }
    const plain = $state.snapshot(value);
    if (this.#db) {
      // A failed write (storage full, a closed database) leaves the change to this visit.
      try {
        writeRows(this.#db, [{ key, value: plain, updatedAt: Date.now() }]).catch(() => {});
      } catch {
        // The database closed under us (another tab upgrading it).
      }
      this.#channel?.postMessage({ key, value: plain });
      return;
    }
    try {
      webStorage()?.setItem(legacyStorageKey(key), JSON.stringify(plain));
    } catch {
      // Storage full or blocked: the change lasts this visit.
    }
  }

  isOshi = (id: number): boolean => this.data.oshi.includes(id);
  toggleOshi = (id: number): void => this.set("oshi", toggle(this.data.oshi, id));

  isOwned = (id: number): boolean => this.data.owned.includes(id);
  toggleOwned = (id: number): void => {
    this.set("owned", toggle(this.data.owned, id));
    if (this.data.ownedAddedAt[id]) {
      const rest = { ...this.data.ownedAddedAt };
      delete rest[id];
      this.set("ownedAddedAt", rest);
    }
  };
  /** Adds cards to owned; returns how many were new. */
  addOwned = (ids: readonly number[], now = Date.now()): number => {
    const fresh = ids.filter((id) => !this.data.owned.includes(id));
    if (fresh.length === 0) return 0;
    this.set("owned", [...this.data.owned, ...fresh]);
    this.set("ownedAddedAt", {
      ...this.data.ownedAddedAt,
      ...Object.fromEntries(fresh.map((id) => [id, now]))
    });
    return fresh.length;
  };

  isFavoriteCard = (id: number): boolean => this.data.favoriteCards.includes(id);
  toggleFavoriteCard = (id: number): void =>
    this.set("favoriteCards", toggle(this.data.favoriteCards, id));
  isFavoriteSong = (id: number): boolean => this.data.favoriteSongs.includes(id);
  toggleFavoriteSong = (id: number): void =>
    this.set("favoriteSongs", toggle(this.data.favoriteSongs, id));
  isFavoriteStory = (key: string): boolean => this.data.favoriteStories.includes(key);
  toggleFavoriteStory = (key: string): void =>
    this.set("favoriteStories", toggle(this.data.favoriteStories, key));

  /** The visitor's copy of a card, or null when they have not set one. */
  cardDetail = (id: number): CardDetail | null => this.data.cardDetails[id] ?? null;
  setCardDetail = (id: number, detail: Omit<CardDetail, "updatedAt">): void =>
    this.set("cardDetails", {
      ...this.data.cardDetails,
      [id]: { ...detail, updatedAt: Date.now() }
    });

  clearMark = (musicId: number, difficulty: string): ClearMark | null =>
    this.data.clears[clearKey(musicId, difficulty)]?.mark ?? null;
  /** None → Clear → FC → AP → none. */
  cycleClear = (musicId: number, difficulty: string): void => {
    const key = clearKey(musicId, difficulty);
    const mark = nextClearMark(this.data.clears[key]?.mark);
    const rest = { ...this.data.clears };
    if (mark === null) delete rest[key];
    else rest[key] = { mark, updatedAt: Date.now() };
    this.set("clears", rest);
  };

  isWanted = (id: number): boolean => this.data.wanted.includes(id);
  toggleWanted = (id: number): void => this.set("wanted", toggle(this.data.wanted, id));
  setCrystals = (value: number | null): void =>
    this.set(
      "crystals",
      value === null || !Number.isFinite(value)
        ? null
        : Math.min(MAX_CRYSTALS, Math.max(0, Math.floor(value)))
    );

  inCompare = (id: number): boolean => this.data.compare.includes(id);
  toggleCompare = (id: number): void => this.set("compare", toggleCompare(this.data.compare, id));
  clearCompare = (): void => this.set("compare", []);

  /** How much is kept here, as settings › Local data shows it. */
  counts = $derived({
    oshi: this.data.oshi.length,
    favorites:
      this.data.favoriteCards.length +
      this.data.favoriteSongs.length +
      this.data.favoriteStories.length,
    owned: this.data.owned.length,
    read: Object.values(this.data.reading).filter((entry) => entry.read).length
  });

  /** Records a view; safe to call from an effect (it does not track what it reads). */
  viewed = (item: Omit<Viewed, "at">): void => {
    const at = Date.now();
    const record = (): void =>
      untrack(() => this.set("viewed", pushViewed(this.data.viewed, { ...item, at })));
    if (this.loaded || !browser) record();
    else this.#early.push(record);
  };

  merge = (backup: unknown): void => {
    const merged = mergeBackup(this.data, backup);
    for (const key of localDataKeys) this.set(key, merged[key]);
  };

  /** Deletes everything kept here except the settings. */
  clear = (): void => {
    const empty = emptyLocalData();
    for (const key of localDataKeys) this.set(key, empty[key]);
  };
}

export const local = new LocalStore();
