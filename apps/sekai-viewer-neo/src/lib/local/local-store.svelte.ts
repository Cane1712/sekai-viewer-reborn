import { browser } from "$app/env";
import type { Region } from "@platform/sekai-domain";
import { untrack } from "svelte";
import {
  MAX_CRYSTALS,
  clearKey,
  emptyAccount,
  emptyLocalData,
  nextClearMark,
  localDataKeys,
  mergeBackup,
  parseStored,
  pushViewed,
  toggle,
  toggleCompare,
  type AccountAddKind,
  type AccountData,
  type CardDetail,
  type ClearMark,
  type LocalData,
  type Viewed
} from "./local-data.js";
import {
  SYNC_BASE_KEY,
  legacyRows,
  legacyStorageKey,
  openLocalDb,
  readRows,
  writeRows,
  writeSynced,
  type LocalRow,
  type StoredRow,
  type SyncRow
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

/** The sync base as saved, and the mark a later save has to name (null: none is saved). */
export type SavedBase = { readonly base: unknown; readonly mark: string | null };

/** `stale`: the base has been written since it was read; nothing was saved. */
export type SyncSave = {
  readonly state: "saved" | "failed" | "stale";
  readonly mark: string | null;
};

const NO_ACCOUNT: AccountData = Object.freeze(emptyAccount()) as AccountData;

/**
 * One server's game account in the local data: owned cards, the visitor's copy of each, clear
 * marks, wanted cards and crystals (`local.account(region)`). Reads are reactive.
 */
export class Account {
  readonly #store: LocalStore;
  readonly region: Region;

  constructor(store: LocalStore, region: Region) {
    this.#store = store;
    this.region = region;
  }

  /** The account's data; empty while the server has none. */
  get data(): AccountData {
    return this.#store.data.accounts[this.region] ?? NO_ACCOUNT;
  }

  #update(change: Partial<AccountData>): void {
    this.#store.set("accounts", {
      ...this.#store.data.accounts,
      [this.region]: { ...this.data, ...change }
    });
  }

  /**
   * Runs a change now, or once the data is read: the change is worked out then, on top of what
   * was read, so one made early never writes an empty account over the stored ones.
   */
  #change(apply: () => void): void {
    this.#store.whenLoaded(apply);
  }

  isOwned = (id: number): boolean => this.data.owned.includes(id);
  toggleOwned = (id: number): void =>
    this.#change(() => {
      if (!this.data.owned.includes(id)) this.#store.accountAdded(this.region, "owned");
      const change: Partial<AccountData> = { owned: toggle(this.data.owned, id) };
      if (this.data.ownedAddedAt[id]) {
        const rest = { ...this.data.ownedAddedAt };
        delete rest[id];
        change.ownedAddedAt = rest;
      }
      this.#update(change);
    });
  /** Adds cards to owned; returns how many were new (0 until the data is read). */
  addOwned = (ids: readonly number[], now = Date.now()): number => {
    let added = 0;
    this.#change(() => {
      const fresh = ids.filter((id) => !this.data.owned.includes(id));
      added = fresh.length;
      if (fresh.length === 0) return;
      this.#store.accountAdded(this.region, "owned");
      this.#update({
        owned: [...this.data.owned, ...fresh],
        ownedAddedAt: {
          ...this.data.ownedAddedAt,
          ...Object.fromEntries(fresh.map((id) => [id, now]))
        }
      });
    });
    return added;
  };

  /** The visitor's copy of a card, or null when they have not set one. */
  cardDetail = (id: number): CardDetail | null => this.data.cardDetails[id] ?? null;
  setCardDetail = (id: number, detail: Omit<CardDetail, "updatedAt">): void =>
    this.#change(() =>
      this.#update({
        cardDetails: { ...this.data.cardDetails, [id]: { ...detail, updatedAt: Date.now() } }
      })
    );

  clearMark = (musicId: number, difficulty: string): ClearMark | null =>
    this.data.clears[clearKey(musicId, difficulty)]?.mark ?? null;
  /** None → Clear → FC → AP → none. */
  cycleClear = (musicId: number, difficulty: string): void =>
    this.#change(() => {
      const key = clearKey(musicId, difficulty);
      const mark = nextClearMark(this.data.clears[key]?.mark);
      if (this.data.clears[key] === undefined) this.#store.accountAdded(this.region, "clear");
      const rest = { ...this.data.clears };
      if (mark === null) delete rest[key];
      else rest[key] = { mark, updatedAt: Date.now() };
      this.#update({ clears: rest });
    });

  isWanted = (id: number): boolean => this.data.wanted.includes(id);
  toggleWanted = (id: number): void =>
    this.#change(() => {
      if (!this.data.wanted.includes(id)) this.#store.accountAdded(this.region, "wanted");
      this.#update({ wanted: toggle(this.data.wanted, id) });
    });
  setCrystals = (value: number | null): void =>
    this.#change(() =>
      this.#update({
        crystals:
          value === null || !Number.isFinite(value)
            ? null
            : Math.min(MAX_CRYSTALS, Math.max(0, Math.floor(value)))
      })
    );
}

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
  #accounts = new Map<Region, Account>();
  #addListeners = new Set<(region: Region, kind: AccountAddKind) => void>();
  #changeListeners = new Set<(key: keyof LocalData) => void>();
  /** When each key last changed (epoch ms; 0 for never), as its row keeps it. */
  #stamps: Partial<Record<keyof LocalData, number>> = {};
  /** The last write of each key that is not saved: still under way, or failed. */
  #unsaved = new Map<keyof LocalData, symbol>();
  /** The sync base for this visit, where there is no database to keep it next to the data. */
  /** The base where there is no database. */
  #syncRow: SyncRow | null = null;
  /** A clear not saved yet: the base still saved does not count, and must go with the next write. */
  #cleared = false;

  /**
   * Calls `listener` with the key each time this tab changes a value (not when another tab or
   * the account sync does). Returns the unsubscribe function.
   */
  onChange(listener: (key: keyof LocalData) => void): () => void {
    this.#changeListeners.add(listener);
    return () => this.#changeListeners.delete(listener);
  }

  /** When `key` last changed; 0 when it never has. */
  stampOf(key: keyof LocalData): number {
    return this.#stamps[key] ?? 0;
  }

  /**
   * Calls `listener` with the server and what happened each time a card is marked owned or
   * wanted, or a song gets its first clear mark, on that server's account. Returns the
   * unsubscribe function.
   */
  onAccountAdd(listener: (region: Region, kind: AccountAddKind) => void): () => void {
    this.#addListeners.add(listener);
    return () => this.#addListeners.delete(listener);
  }

  /** Tells the `onAccountAdd` listeners that `region`'s account just gained something. */
  accountAdded(region: Region, kind: AccountAddKind): void {
    for (const listener of this.#addListeners) listener(region, kind);
  }

  load(): void {
    if (!browser || this.#started) return;
    this.#started = true;
    void this.#open();
  }

  /** One server's account (the same object for the same server). */
  account = (region: Region): Account => {
    let account = this.#accounts.get(region);
    if (!account) {
      account = new Account(this, region);
      this.#accounts.set(region, account);
    }
    return account;
  };

  async #open(): Promise<void> {
    const storage = webStorage();
    const db = await openLocalDb();
    let rows: StoredRow[] = [];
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
      const key = localDataKeys.find((name) => name === row.key);
      if (!key || row.key === SYNC_BASE_KEY) continue;
      (next as Record<string, unknown>)[key] = parseStored(key, row.value);
      if (Number.isFinite(row.updatedAt)) this.#stamps[key] = row.updatedAt;
    }
    this.data = next;
    this.loaded = true;
    this.#listen();
    for (const change of this.#early.splice(0)) change();
  }

  /** The rows as saved, reopening a database that closed under us; null when it cannot be read. */
  async #readSaved(): Promise<StoredRow[] | null> {
    if (!this.#db) return null;
    try {
      return await readRows(this.#db);
    } catch {
      const db = await openLocalDb();
      if (!db) return null;
      this.#db = db;
      return readRows(db).catch(() => null);
    }
  }

  /**
   * Takes what other tabs saved. Their messages do not reach a tab that is frozen, and a change
   * made on top of old data would undo theirs.
   */
  async #refresh(): Promise<StoredRow[] | null> {
    const rows = await this.#readSaved();
    for (const row of rows ?? []) {
      const key = localDataKeys.find((name) => name === row.key);
      if (!key || row.key === SYNC_BASE_KEY || this.#unsaved.has(key)) continue;
      if (row.updatedAt === this.#stamps[key]) continue;
      this.set(key, parseStored(key, row.value), false);
      this.#stamps[key] = row.updatedAt;
    }
    return rows;
  }

  #listen(): void {
    const apply = (key: keyof LocalData, value: unknown, updatedAt?: unknown): void => {
      this.set(key, parseStored(key, value), false);
      if (typeof updatedAt === "number") this.#stamps[key] = updatedAt;
    };
    if (this.#db) {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void this.#refresh();
      });
      window.addEventListener("pageshow", (event) => {
        if (event.persisted) void this.#refresh();
      });
    }
    if (this.#db && typeof BroadcastChannel !== "undefined") {
      this.#channel = new BroadcastChannel(CHANNEL);
      this.#channel.onmessage = (
        event: MessageEvent<{ key?: unknown; value?: unknown; updatedAt?: unknown }>
      ) => {
        const key = localDataKeys.find((name) => name === event.data?.key);
        if (key) apply(key, event.data.value, event.data.updatedAt);
      };
      return;
    }
    window.addEventListener("storage", (event) => {
      const key = localDataKeys.find((name) => legacyStorageKey(name) === event.key);
      if (!key) return;
      // This tab's base does not match what another one wrote.
      this.#syncRow = null;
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
    this.#persist(key, Date.now());
    for (const listener of this.#changeListeners) listener(key);
  }

  /** The sync base as saved, once this tab holds everything saved along with it. */
  async readSyncBase(): Promise<SavedBase> {
    const rows = await this.#refresh();
    const row = rows
      ? rows.find((item): item is SyncRow => item.key === SYNC_BASE_KEY)
      : this.#syncRow;
    return { base: this.#cleared ? null : (row?.value ?? null), mark: row?.mark ?? null };
  }

  /**
   * Takes values from the account sync, keeping their stamps, and saves them together with the
   * base that matches them and every change of this tab not saved yet: a base ahead of the data
   * would make what is missing look removed. Change listeners are not told.
   */
  async applySynced(
    values: Partial<Record<keyof LocalData, { value: unknown; updatedAt: number }>>,
    base: unknown,
    mark: string | null
  ): Promise<SyncSave> {
    for (const key of localDataKeys) {
      const entry = values[key];
      if (!entry) continue;
      this.set(key, parseStored(key, entry.value), false);
      this.#stamps[key] = entry.updatedAt;
    }
    if (!browser || !this.loaded) return { state: "failed", mark };
    const rows = localDataKeys
      .filter((key) => values[key] || this.#unsaved.has(key))
      .map((key) => this.#rowOf(key));
    const row: SyncRow = { key: SYNC_BASE_KEY, value: base, mark: crypto.randomUUID() };
    const state = await this.#save(rows, async () => {
      if (this.#db) return writeSynced(this.#db, rows, row, mark);
      if ((this.#syncRow?.mark ?? null) !== mark) return false;
      this.#toStorage(rows);
      this.#syncRow = row;
      return true;
    });
    if (state === "saved") this.#cleared = false;
    if (state === "stale") {
      for (const key of localDataKeys) if (values[key]) this.#unsaved.delete(key);
      await this.#refresh();
    }
    return { state, mark: state === "saved" ? row.mark : mark };
  }

  #rowOf(key: keyof LocalData): LocalRow {
    return { key, value: $state.snapshot(this.data[key]), updatedAt: this.stampOf(key) };
  }

  #toStorage(rows: readonly LocalRow[]): void {
    for (const { key, value } of rows) {
      webStorage()?.setItem(legacyStorageKey(key), JSON.stringify(value));
    }
  }

  #persist(key: keyof LocalData, updatedAt: number): void {
    this.#stamps[key] = updatedAt;
    void this.#write([key]);
  }

  /** Saves `keys`; after a clear also the rest of it, or the old base would outlive the data. */
  async #write(keys: readonly (keyof LocalData)[]): Promise<void> {
    const cleared = this.#cleared;
    const rows = localDataKeys
      .filter((key) => keys.includes(key) || (cleared && this.#unsaved.has(key)))
      .map((key) => this.#rowOf(key));
    const base: SyncRow = { key: SYNC_BASE_KEY, value: null, mark: crypto.randomUUID() };
    const state = await this.#save(rows, async () => {
      if (this.#db) await writeRows(this.#db, cleared ? [...rows, base] : rows);
      else this.#toStorage(rows);
      return true;
    });
    if (cleared && state === "saved") this.#cleared = false;
  }

  /** Runs `write` for `rows`, noting them as unsaved until it is through; then tells other tabs. */
  async #save(
    rows: readonly LocalRow[],
    write: () => Promise<boolean>
  ): Promise<SyncSave["state"]> {
    const token = Symbol("write");
    for (const { key } of rows) this.#unsaved.set(key, token);
    try {
      if (!(await write())) return "stale";
    } catch {
      // Storage full or a closed database: the change lasts this visit, or until a later save.
      return "failed";
    }
    for (const { key } of rows) {
      if (this.#unsaved.get(key) === token) this.#unsaved.delete(key);
    }
    for (const row of rows) this.#channel?.postMessage(row);
    return "saved";
  }

  isOshi = (id: number): boolean => this.data.oshi.includes(id);
  toggleOshi = (id: number): void => this.set("oshi", toggle(this.data.oshi, id));

  isFavoriteCard = (id: number): boolean => this.data.favoriteCards.includes(id);
  toggleFavoriteCard = (id: number): void =>
    this.set("favoriteCards", toggle(this.data.favoriteCards, id));
  isFavoriteSong = (id: number): boolean => this.data.favoriteSongs.includes(id);
  toggleFavoriteSong = (id: number): void =>
    this.set("favoriteSongs", toggle(this.data.favoriteSongs, id));
  isFavoriteStory = (key: string): boolean => this.data.favoriteStories.includes(key);
  toggleFavoriteStory = (key: string): void =>
    this.set("favoriteStories", toggle(this.data.favoriteStories, key));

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
    /** Owned cards on every server together. */
    owned: Object.values(this.data.accounts).reduce(
      (total, account) => total + (account?.owned.length ?? 0),
      0
    ),
    read: Object.values(this.data.reading).filter((entry) => entry.read).length
  });

  /** Runs `apply` now when the data is read (or on the server), else once it is. */
  whenLoaded(apply: () => void): void {
    if (this.loaded || !browser) apply();
    else this.#early.push(apply);
  }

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

  /**
   * Deletes everything kept here except the settings, and the sync base with it in one write:
   * what is cleared here must never count as removed from the account.
   */
  clear = (): void =>
    this.whenLoaded(() => {
      const empty = emptyLocalData();
      for (const key of localDataKeys) {
        this.set(key, empty[key], false);
        this.#stamps[key] = Date.now();
      }
      if (!browser) return;
      this.#syncRow = null;
      this.#cleared = true;
      void this.#write(localDataKeys);
      for (const key of localDataKeys) {
        for (const listener of this.#changeListeners) listener(key);
      }
    });
}

export const local = new LocalStore();
