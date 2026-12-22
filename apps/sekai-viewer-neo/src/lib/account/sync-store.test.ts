// @vitest-environment jsdom
// The sync engine on the real store: what must never turn into a removal from the account.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  legacyStorageKey,
  type LocalRow,
  type StoredRow,
  type SyncRow
} from "#lib/local/local-db.js";
import { localDataKeys } from "#lib/local/local-data.js";
import { SyncEngine, type Remote, type SyncApi } from "./sync.js";
import type { Entries, SyncDoc } from "./sync-doc.js";

const disk = vi.hoisted(() => ({ rows: new Map<string, unknown>(), failures: 0, there: true }));

vi.mock("$app/env", () => ({ browser: true, dev: false }));
vi.mock("#lib/local/local-db.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("#lib/local/local-db.js")>();
  const put = (rows: readonly StoredRow[]): void => {
    if (disk.failures > 0) {
      disk.failures--;
      throw new Error("quota");
    }
    for (const row of rows) disk.rows.set(row.key, structuredClone(row));
  };
  return {
    ...original,
    openLocalDb: async () => (disk.there ? { close: () => {} } : null),
    readRows: async () => structuredClone([...disk.rows.values()]),
    writeRows: async (_db: unknown, rows: readonly StoredRow[]) => put(rows),
    writeSynced: async (
      _db: unknown,
      rows: readonly LocalRow[],
      base: SyncRow,
      mark: string | null
    ) => {
      const saved = disk.rows.get(original.SYNC_BASE_KEY) as SyncRow | undefined;
      if ((saved?.mark ?? null) !== mark) return false;
      put([...rows, base]);
      return true;
    }
  };
});

type Store = (typeof import("#lib/local/local-store.svelte.js"))["local"];

let remote: Remote;
let signedIn: boolean;

/** A tab of the browser, opened (or reloaded) now. */
const tab = async (): Promise<Store> => {
  vi.resetModules();
  const { local } = await import("#lib/local/local-store.svelte.js");
  local.load();
  await vi.waitFor(() => expect(local.loaded).toBe(true));
  return local;
};

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

const write: SyncApi["put"] = async (_token, doc, revision) => {
  if (revision !== remote.revision) return { ok: false };
  remote = { doc: structuredClone(doc), revision: revision + 1 };
  return { ok: true };
};

const read: SyncApi["get"] = async () => structuredClone(remote);

const sync = (store: Store, put = write, get = read): Promise<void> =>
  new SyncEngine({
    api: { get, put, remove: async () => {} },
    side: {
      settingKeys: [],
      entries: () =>
        Object.fromEntries(
          localDataKeys.map((key) => [
            key,
            { value: JSON.parse(JSON.stringify(store.data[key])), updatedAt: store.stampOf(key) }
          ])
        ) as Entries,
      readBase: () => store.readSyncBase(),
      apply: (entries, base, mark) => store.applySynced(entries, base, mark)
    },
    sub: "u1",
    signedIn: () => signedIn,
    signInId: () => "in1",
    onDeleted: () => {},
    token: async () => "tok",
    now: Date.now,
    newId: () => "copy",
    exclusive: (run) => run(),
    onStatus: () => {},
    setTimer: () => 0,
    clearTimer: () => {}
  }).run();

const cards = (): unknown => (remote.doc as SyncDoc).keys.favoriteCards?.value;

beforeEach(() => {
  disk.rows.clear();
  disk.failures = 0;
  disk.there = true;
  localStorage.clear();
  remote = { doc: null, revision: 0 };
  signedIn = true;
});

describe("the account keeps", () => {
  it("a change this device could not save, after a reload", async () => {
    const store = await tab();
    store.toggleFavoriteCard(1);
    await sync(store);
    disk.failures = 1;
    store.toggleFavoriteCard(2);
    await settled();
    await sync(store);
    await sync(await tab());
    expect(cards()).toEqual([1, 2]);
  });

  it("another device's change whose first save here failed", async () => {
    const store = await tab();
    store.toggleFavoriteCard(1);
    await sync(store);
    store.toggleFavoriteSong(9);
    await settled();
    const doc = remote.doc as SyncDoc;
    const favoriteCards = { value: [1, 7], updatedAt: Date.now() + 5 };
    remote = {
      doc: { ...doc, keys: { ...doc.keys, favoriteCards } },
      revision: remote.revision + 1
    };
    disk.failures = 1;
    await sync(store);
    await sync(await tab());
    expect(cards()).toEqual([1, 7]);
  });

  it("everything when another tab clears this device during a write", async () => {
    const store = await tab();
    store.toggleFavoriteCard(1);
    await sync(store);
    const other = await tab();
    store.toggleFavoriteCard(2);
    await settled();
    // The clearing tab signs out first, but this one may not see that before its answer lands.
    await sync(store, async (...args) => {
      const written = await write(...args);
      other.clear();
      await settled();
      return written;
    });
    const later = await tab();
    expect(later.data.favoriteCards).toEqual([]);
    await sync(later);
    expect(cards()).toEqual([1, 2]);
    expect(later.data.favoriteCards).toEqual([1, 2]);
  });

  it("everything when another tab clears this device during a read", async () => {
    const store = await tab();
    store.toggleFavoriteCard(1);
    await sync(store);
    const other = await tab();
    await sync(store, write, async () => {
      signedIn = false;
      other.clear();
      await settled();
      return structuredClone(remote);
    });
    expect(cards()).toEqual([1]);
    expect((await tab()).data.favoriteCards).toEqual([]);
  });

  it("everything when a clear could not be saved and something is marked after it", async () => {
    const store = await tab();
    store.toggleFavoriteCard(1);
    store.toggleFavoriteCard(2);
    await settled();
    await sync(store);
    disk.failures = 1;
    store.clear();
    await settled();
    store.toggleFavoriteCard(9);
    await settled();
    const later = await tab();
    expect(later.data.favoriteCards).toEqual([9]);
    await sync(later);
    expect(new Set(cards() as number[])).toEqual(new Set([1, 2, 9]));
  });

  it("everything when a tab without a database is cleared from another one", async () => {
    disk.there = false;
    const store = await tab();
    store.toggleFavoriteCard(1);
    await sync(store);
    const cleared = (): void =>
      void window.dispatchEvent(
        new StorageEvent("storage", { key: legacyStorageKey("favoriteCards"), newValue: "[]" })
      );
    cleared();
    expect(store.data.favoriteCards).toEqual([]);
    await sync(store);
    expect(cards()).toEqual([1]);
    // The same while this tab writes the account.
    store.toggleFavoriteCard(2);
    await sync(store, async (...args) => {
      const written = await write(...args);
      cleared();
      return written;
    });
    await sync(store);
    expect(cards()).toEqual([1, 2]);
  });
});
