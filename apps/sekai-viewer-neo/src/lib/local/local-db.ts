// Where the visitor's local data lives: IndexedDB `neo_local`, one row per LocalData key with the
// time it last changed. The database version is the schema version: raise it, and add a step to
// `upgrade`, when the rows change shape. Before IndexedDB the data was in localStorage
// (`neo_local_<key>`); the first load moves it over (`legacyRows`).
import type { LocalData } from "./local-data.js";

export const LOCAL_DB_NAME = "neo_local";
/** The schema version. 1: the store `data`, rows `{ key, value, updatedAt }`. */
export const LOCAL_DB_VERSION = 1;
const STORE = "data";

/** The row that holds what the account sync last agreed on, next to the data it describes. */
export const SYNC_BASE_KEY = "syncBase";

export type LocalRow = {
  readonly key: keyof LocalData;
  readonly value: unknown;
  readonly updatedAt: number;
};

/** `mark` is new with every write, so a tab can tell that another one has written it. */
export type SyncRow = {
  readonly key: typeof SYNC_BASE_KEY;
  readonly value: unknown;
  readonly mark: string;
};

export type StoredRow = LocalRow | SyncRow;

export const legacyStorageKey = (key: keyof LocalData): string => `neo_local_${key}`;

/**
 * The rows localStorage held before IndexedDB, read raw (`parseStored` checks them later). A
 * value that is not JSON is left out.
 */
export const legacyRows = (
  storage: Pick<Storage, "getItem">,
  keys: readonly (keyof LocalData)[],
  now: number
): LocalRow[] =>
  keys.flatMap((key) => {
    try {
      const raw = storage.getItem(legacyStorageKey(key));
      return raw === null ? [] : [{ key, value: JSON.parse(raw) as unknown, updatedAt: now }];
    } catch {
      return [];
    }
  });

const upgrade = (db: IDBDatabase, from: number): void => {
  if (from < 1) db.createObjectStore(STORE, { keyPath: "key" });
};

const committed = (transaction: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("aborted"));
    transaction.onerror = () => reject(transaction.error ?? new Error("failed"));
  });

/** Opens the database, or null where IndexedDB is missing or refused (some private modes). */
export const openLocalDb = (): Promise<IDBDatabase | null> =>
  new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(LOCAL_DB_NAME, LOCAL_DB_VERSION);
    } catch {
      return resolve(null);
    }
    request.onupgradeneeded = (event) => upgrade(request.result, event.oldVersion);
    request.onsuccess = () => {
      const db = request.result;
      // Another tab's newer version takes over: close so its upgrade can run.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });

export const readRows = (db: IDBDatabase): Promise<StoredRow[]> =>
  new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as StoredRow[]);
    request.onerror = () => reject(request.error ?? new Error("failed"));
  });

/** Writes rows in one transaction; resolves once it is committed. */
export const writeRows = (db: IDBDatabase, rows: readonly StoredRow[]): Promise<void> => {
  const transaction = db.transaction(STORE, "readwrite");
  const store = transaction.objectStore(STORE);
  for (const row of rows) store.put(row);
  return committed(transaction);
};

/**
 * Writes rows and their sync base in one transaction, unless the base saved now is not the one
 * marked `mark` any more (null: none was saved). False then, with nothing written.
 */
export const writeSynced = async (
  db: IDBDatabase,
  rows: readonly LocalRow[],
  base: SyncRow,
  mark: string | null
): Promise<boolean> => {
  const transaction = db.transaction(STORE, "readwrite");
  const store = transaction.objectStore(STORE);
  let current = false;
  const request = store.get(SYNC_BASE_KEY);
  request.onsuccess = () => {
    current = ((request.result as SyncRow | undefined)?.mark ?? null) === mark;
    if (current) for (const row of [...rows, base]) store.put(row);
  };
  await committed(transaction);
  return current;
};
