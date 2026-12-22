import { afterEach, describe, expect, it, vi } from "vitest";
import {
  legacyRows,
  legacyStorageKey,
  LOCAL_DB_NAME,
  LOCAL_DB_VERSION,
  openLocalDb,
  readRows,
  SYNC_BASE_KEY,
  writeRows,
  writeSynced,
  type LocalRow,
  type SyncRow
} from "./local-db.js";

describe("local database", () => {
  it("reads what localStorage held before, skipping values that are not JSON", () => {
    const stored: Record<string, string> = {
      [legacyStorageKey("oshi")]: "[3,1]",
      [legacyStorageKey("compare")]: "{broken"
    };
    const storage = { getItem: (key: string) => stored[key] ?? null };
    expect(legacyRows(storage, ["oshi", "compare", "reminders"], 42)).toEqual([
      { key: "oshi", value: [3, 1], updatedAt: 42 }
    ]);
  });

  it("leaves out a key whose read throws", () => {
    const storage = {
      getItem: (key: string): string | null => {
        if (key === legacyStorageKey("compare")) throw new Error("blocked");
        return "[1]";
      }
    };
    expect(legacyRows(storage, ["compare", "oshi"], 7)).toEqual([
      { key: "oshi", value: [1], updatedAt: 7 }
    ]);
  });
});

// A just-enough IndexedDB: one database whose object stores keep rows by their `key`. Requests
// answer on a later tick, as the real ones do; `mode` picks how the next open or transaction goes.
type Handler = (() => void) | null;
type FakeRequest<T> = {
  result: T;
  error: Error | null;
  onsuccess: Handler;
  onerror: Handler;
};

class FakeStore {
  constructor(private rows: Map<string, LocalRow>) {}
  put(row: LocalRow): void {
    this.rows.set(row.key, structuredClone(row));
  }
  get(key: string): FakeRequest<LocalRow | undefined> {
    const request: FakeRequest<LocalRow | undefined> = {
      result: this.rows.get(key),
      error: null,
      onsuccess: null,
      onerror: null
    };
    // Before the transaction completes, as in a real one.
    queueMicrotask(() => request.onsuccess?.());
    return request;
  }
  getAll(): FakeRequest<LocalRow[]> {
    const request: FakeRequest<LocalRow[]> = {
      result: [],
      error: null,
      onsuccess: null,
      onerror: null
    };
    setTimeout(() => {
      if (fake.readFails) {
        request.error = new Error("read failed");
        request.onerror?.();
      } else {
        request.result = [...this.rows.values()];
        request.onsuccess?.();
      }
    });
    return request;
  }
}

type FakeTransaction = {
  error: Error | null;
  oncomplete: Handler;
  onabort: Handler;
  onerror: Handler;
  objectStore: () => FakeStore;
};

const fake = {
  version: 0,
  stores: new Map<string, Map<string, LocalRow>>(),
  readFails: false,
  txOutcome: "complete" as "complete" | "abort" | "error" | "abort-silent",
  openOutcome: "success" as "success" | "error" | "blocked" | "throw",
  upgrades: [] as number[],
  closed: 0,
  db: null as null | {
    onversionchange: Handler;
    close: () => void;
    transaction: (name: string) => FakeTransaction;
    createObjectStore: (name: string, options: { keyPath: string }) => void;
  },
  reset(): void {
    this.version = 0;
    this.stores = new Map();
    this.readFails = false;
    this.txOutcome = "complete";
    this.openOutcome = "success";
    this.upgrades = [];
    this.closed = 0;
    this.db = null;
  },
  open(name: string, version: number) {
    expect(name).toBe(LOCAL_DB_NAME);
    if (this.openOutcome === "throw") throw new Error("denied");
    const db = {
      onversionchange: null as Handler,
      close: () => {
        this.closed += 1;
      },
      createObjectStore: (store: string) => {
        this.stores.set(store, new Map());
      },
      transaction: (store: string): FakeTransaction => {
        const rows = this.stores.get(store);
        if (!rows) throw new Error("no such store");
        const transaction: FakeTransaction = {
          error: null,
          oncomplete: null,
          onabort: null,
          onerror: null,
          objectStore: () => new FakeStore(rows)
        };
        setTimeout(() => {
          if (this.txOutcome === "complete") transaction.oncomplete?.();
          else if (this.txOutcome === "abort") {
            transaction.error = new Error("quota");
            transaction.onabort?.();
          } else if (this.txOutcome === "abort-silent") transaction.onabort?.();
          else transaction.onerror?.();
        });
        return transaction;
      }
    };
    this.db = db;
    const request = {
      result: db,
      onupgradeneeded: null as ((event: { oldVersion: number }) => void) | null,
      onsuccess: null as Handler,
      onerror: null as Handler,
      onblocked: null as Handler
    };
    setTimeout(() => {
      if (this.openOutcome === "error") return request.onerror?.();
      if (this.openOutcome === "blocked") return request.onblocked?.();
      if (this.version < version) {
        this.upgrades.push(this.version);
        request.onupgradeneeded?.({ oldVersion: this.version });
        this.version = version;
      }
      request.onsuccess?.();
    });
    return request;
  }
};

const row = (key: "oshi" | "compare", value: unknown, updatedAt = 1): LocalRow => ({
  key,
  value,
  updatedAt
});

afterEach(() => {
  vi.unstubAllGlobals();
  fake.reset();
});

describe("openLocalDb", () => {
  it("is null where there is no IndexedDB", async () => {
    vi.stubGlobal("indexedDB", undefined);
    expect(await openLocalDb()).toBeNull();
  });

  it("is null where opening throws, fails or is blocked", async () => {
    vi.stubGlobal("indexedDB", fake);
    for (const outcome of ["throw", "error", "blocked"] as const) {
      fake.openOutcome = outcome;
      expect(await openLocalDb()).toBeNull();
    }
  });

  it("creates the data store on the first open and does not upgrade again", async () => {
    vi.stubGlobal("indexedDB", fake);
    expect(LOCAL_DB_VERSION).toBe(1);
    expect(await openLocalDb()).toBe(fake.db);
    expect(fake.upgrades).toEqual([0]);
    expect(fake.stores.has("data")).toBe(true);
    await openLocalDb();
    expect(fake.upgrades).toEqual([0]);
  });

  it("closes when another tab wants a newer version", async () => {
    vi.stubGlobal("indexedDB", fake);
    await openLocalDb();
    expect(fake.closed).toBe(0);
    fake.db?.onversionchange?.();
    expect(fake.closed).toBe(1);
  });
});

describe("rows", () => {
  it("are written in one transaction and read back", async () => {
    vi.stubGlobal("indexedDB", fake);
    const db = (await openLocalDb()) as unknown as IDBDatabase;
    await writeRows(db, [row("oshi", [1, 2]), row("compare", [9], 5)]);
    await writeRows(db, [row("oshi", [3], 8)]);
    const rows = await readRows(db);
    expect(rows).toEqual([row("oshi", [3], 8), row("compare", [9], 5)]);
  });

  it("are written with the sync base only while the saved base is the one read", async () => {
    vi.stubGlobal("indexedDB", fake);
    const db = (await openLocalDb()) as unknown as IDBDatabase;
    const base = (mark: string): SyncRow => ({ key: SYNC_BASE_KEY, value: {}, mark });
    expect(await writeSynced(db, [row("oshi", [1])], base("a"), "other")).toBe(false);
    expect(await readRows(db)).toEqual([]);
    expect(await writeSynced(db, [row("oshi", [1])], base("a"), null)).toBe(true);
    expect(await writeSynced(db, [row("oshi", [2])], base("b"), null)).toBe(false);
    expect(await writeSynced(db, [row("oshi", [2])], base("b"), "a")).toBe(true);
    expect(await readRows(db)).toEqual([row("oshi", [2]), base("b")]);
  });

  it("report a failed read", async () => {
    vi.stubGlobal("indexedDB", fake);
    const db = (await openLocalDb()) as unknown as IDBDatabase;
    fake.readFails = true;
    await expect(readRows(db)).rejects.toThrow("read failed");
  });

  it("report a write that aborts or fails", async () => {
    vi.stubGlobal("indexedDB", fake);
    const db = (await openLocalDb()) as unknown as IDBDatabase;
    fake.txOutcome = "abort";
    await expect(writeRows(db, [row("oshi", [1])])).rejects.toThrow("quota");
    fake.txOutcome = "abort-silent";
    await expect(writeRows(db, [row("oshi", [1])])).rejects.toThrow("aborted");
    fake.txOutcome = "error";
    await expect(writeRows(db, [row("oshi", [1])])).rejects.toThrow("failed");
  });
});
