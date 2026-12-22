// The account sync (DESIGN.md › Account): reads the account's document, works out the plan
// (`sync-doc.ts`) against what both held after the last sync (the base), applies it here and
// writes the account when it is behind, with the revision it read so a write from another device
// in between is never overwritten (409: read again).
// Framework-free; `account.svelte.ts` wires it to the stores and the page.
import type { SavedBase, SyncSave } from "#lib/local/local-store.svelte.js";
import {
  firstLink,
  parseSyncDoc,
  reconcile,
  toSyncDoc,
  type AccountCopy,
  type Entries,
  type SyncDoc
} from "./sync-doc.js";
import { same } from "./sync-merge.js";

export type Remote = { readonly doc: unknown; readonly revision: number };
/** `ok: false`: the account changed since it was read (409). */
export type PutResult = { readonly ok: boolean };

/** Neo's `/api/account/data`, which forwards to sekai-api's `/me/data`. */
export type SyncApi = {
  get(token: string, keepalive: boolean): Promise<Remote>;
  put(token: string, doc: SyncDoc, revision: number, keepalive: boolean): Promise<PutResult>;
  /** Deletes the account's document. */
  remove(token: string): Promise<void>;
};

/** What this device last shared with the account of `sub`. */
export type SyncBase = {
  readonly sub: string;
  /** What both held after the last sync; null when nothing was read from the account yet. */
  readonly doc: SyncDoc | null;
  /** A document being written: the base instead, when the account turns out to hold it. */
  readonly pending: SyncDoc | null;
  /** The sign-in it was saved under. */
  readonly signInId: string | null;
};

/** This device's side: the stamped values, the base, and how to take the account's values. */
export type SyncSide = {
  entries(): Entries;
  /** The saved base (a `SyncBase`), once `entries()` holds everything saved along with it. */
  readBase(): Promise<SavedBase>;
  /** Takes values and saves them with their base, if the saved one is still marked `mark`. */
  apply(entries: Entries, base: SyncBase, mark: string | null): Promise<SyncSave>;
  readonly settingKeys: readonly string[];
};

export type SyncStatus = "idle" | "syncing" | "synced" | "failed";

export type EngineDeps = {
  readonly api: SyncApi;
  readonly side: SyncSide;
  readonly sub: string;
  /** Whether the browser is still signed in as `sub`: another tab may have signed out. */
  readonly signedIn: () => boolean;
  /** Names the sign-in on this browser. */
  readonly signInId: () => string | null;
  /** The account's data was deleted from another device. */
  readonly onDeleted: () => void;
  readonly token: () => Promise<string | null>;
  readonly now: () => number;
  /** A new document's ID. */
  readonly newId: () => string;
  /** Runs one sync at a time across this browser's tabs, which share the data and the base. */
  readonly exclusive: (run: () => Promise<void>) => Promise<void>;
  readonly onStatus: (status: SyncStatus, syncedAt: number | null) => void;
  readonly setTimer: (run: () => void, ms: number) => unknown;
  readonly clearTimer: (timer: unknown) => void;
};

/** A change is written this long after the last one in a row. */
export const PUSH_DELAY_MS = 2000;
/** A tab coming back reads the account again when its last sync is at least this old. */
export const REFRESH_AFTER_MS = 60_000;
/** Conflicts in a row before a sync gives up until the next change. */
const MAX_ATTEMPTS = 3;

/** A 401 from the API: the token was refused. */
export class Unauthorized extends Error {}

export class SyncEngine {
  readonly #deps: EngineDeps;
  #running: Promise<void> | null = null;
  #again = false;
  #keepalive = false;
  #timer: unknown = null;
  #lastRun = 0;
  #stopped = false;

  constructor(deps: EngineDeps) {
    this.#deps = deps;
  }

  /** Syncs now; a call during a sync runs once more after it. */
  run(keepalive = false): Promise<void> {
    if (this.#stopped) return Promise.resolve();
    this.#keepalive = keepalive;
    if (this.#running) {
      this.#again = true;
      return this.#running;
    }
    this.#running = this.#loop().finally(() => {
      this.#running = null;
    });
    return this.#running;
  }

  async #loop(): Promise<void> {
    do {
      this.#again = false;
      await this.#once(this.#keepalive);
    } while (this.#again && !this.#stopped);
  }

  async #once(keepalive: boolean): Promise<void> {
    const deps = this.#deps;
    this.#lastRun = deps.now();
    deps.onStatus("syncing", null);
    try {
      const token = await deps.token();
      if (!token) {
        deps.onStatus("idle", null);
        return;
      }
      await deps.exclusive(() => this.#sync(token, keepalive));
      if (!deps.signedIn()) deps.onStatus("idle", null);
    } catch {
      deps.onStatus("failed", null);
    }
  }

  /** Whether this sync must not touch anything any more. */
  #over(): boolean {
    return this.#stopped || !this.#deps.signedIn();
  }

  async #sync(token: string, keepalive: boolean): Promise<void> {
    const deps = this.#deps;
    const { api, side, now, onStatus } = deps;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const { base, mark } = await side.readBase();
      if (this.#over()) return;
      const remote = await api.get(token, keepalive);
      if (!this.#over() && this.#isDeleted(base, remote)) {
        deps.onDeleted();
        return;
      }
      const written = await this.#exchange(token, remote, mark, keepalive);
      if (this.#over()) return;
      if (written) {
        onStatus("synced", now());
        return;
      }
    }
    onStatus("failed", null);
  }

  /**
   * Joins `remote` with this device and writes the account. False when either changed meanwhile:
   * the account (409), or the data here in a way that is not this tab's (`mark`: another tab
   * cleared it or synced).
   */
  async #exchange(
    token: string,
    remote: Remote,
    mark: string | null,
    keepalive: boolean
  ): Promise<boolean> {
    const { api, side, sub, now, newId, signInId } = this.#deps;
    const account = parseSyncDoc(remote.doc, side.settingKeys);
    const saved = await side.readBase();
    if (this.#over() || saved.mark !== mark) return false;
    // Nothing may wait between reading this device's values and taking the joined ones.
    const base = this.#baseOf(saved.base, account);
    const plan = base
      ? reconcile(base, side.entries(), account.entries)
      : firstLink(side.entries(), account.entries, now());
    const joined = toSyncDoc(account.id ?? newId(), plan.entries);
    // From here this device holds all of `remote`, so that is the base until the write is through.
    const doc = account.id === null ? null : toSyncDoc(account.id, account.entries);
    const pending = plan.push ? joined : null;
    const taken = await side.apply(plan.apply, { sub, doc, pending, signInId: signInId() }, mark);
    if (taken.state === "stale" || this.#over()) return false;
    if (!plan.push) return true;
    const written = await api.put(token, joined, remote.revision, keepalive);
    if (written.ok && !this.#over()) {
      await side.apply({}, { sub, doc: joined, pending: null, signInId: signInId() }, taken.mark);
    }
    return written.ok;
  }

  /**
   * Whether the copy this device synced with under this sign-in is gone, even if another one has
   * been started since. Then nothing here goes back by itself; the next sign-in joins.
   */
  #isDeleted(saved: unknown, remote: Remote): boolean {
    const base = (saved ?? {}) as Partial<SyncBase>;
    const { sub, signInId, side } = this.#deps;
    if (base.sub !== sub || !base.doc || base.signInId !== signInId()) return false;
    return parseSyncDoc(remote.doc, side.settingKeys).id !== base.doc.id;
  }

  /** What to compare with, if a base of this account and of the copy it holds now is saved. */
  #baseOf(saved: unknown, account: AccountCopy): Entries | null {
    const { sub, side } = this.#deps;
    const base = (saved ?? {}) as Partial<SyncBase>;
    if (account.id === null || base.sub !== sub) return null;
    const pending = parseSyncDoc(base.pending, side.settingKeys);
    // A write whose answer was lost, or that this tab did not live to see through.
    if (pending.id === account.id && same(pending.entries, account.entries)) return pending.entries;
    const doc = parseSyncDoc(base.doc, side.settingKeys);
    return doc.id === account.id ? doc.entries : null;
  }

  /** A change here: written after `PUSH_DELAY_MS` without another. */
  changed(): void {
    if (this.#stopped) return;
    if (this.#timer !== null) this.#deps.clearTimer(this.#timer);
    this.#timer = this.#deps.setTimer(() => {
      this.#timer = null;
      void this.run();
    }, PUSH_DELAY_MS);
  }

  /** The tab is being hidden: a change still waiting goes now, with `keepalive`. */
  hidden(): void {
    if (this.#timer === null) return;
    this.#deps.clearTimer(this.#timer);
    this.#timer = null;
    void this.run(true);
  }

  /** The tab is visible again: reads the account when the last sync is old. */
  visible(): void {
    if (this.#deps.now() - this.#lastRun >= REFRESH_AFTER_MS) void this.run();
  }

  stop(): void {
    this.#stopped = true;
    if (this.#timer !== null) this.#deps.clearTimer(this.#timer);
    this.#timer = null;
  }
}

/** A request that takes longer fails, so it does not hold up the other tabs' syncs. */
const TIMEOUT_MS = 20_000;

/** The largest body sent with `keepalive` (browsers refuse more than 64 KiB in flight). */
const KEEPALIVE_MAX_BYTES = 60 * 1024;

const isRemote = (value: unknown): value is Remote =>
  typeof value === "object" &&
  value !== null &&
  "doc" in value &&
  Number.isInteger((value as { revision?: unknown }).revision);

/** The account document and revision in an answer of `/api/account/data`. */
const remoteOf = (body: unknown): Remote => {
  const record = (body ?? {}) as { data?: unknown; revision?: unknown };
  const remote = { doc: record.data ?? null, revision: record.revision };
  if (!isRemote(remote)) throw new Error("malformed account data");
  return remote;
};

/** The browser's client of Neo's `/api/account/data`. */
export const accountApi = (
  fetch: typeof globalThis.fetch,
  path = "/api/account/data"
): SyncApi => ({
  async get(token, keepalive) {
    const response = await fetch(path, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      keepalive
    });
    if (response.status === 401) throw new Unauthorized();
    if (!response.ok) throw new Error(`account data read failed: ${response.status}`);
    return remoteOf(await response.json());
  },
  async put(token, doc, revision, keepalive) {
    const body = JSON.stringify({ data: doc, revision });
    const response = await fetch(path, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json"
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      keepalive: keepalive && new TextEncoder().encode(body).byteLength <= KEEPALIVE_MAX_BYTES
    });
    if (response.status === 409) return { ok: false };
    if (response.status === 401) throw new Unauthorized();
    if (!response.ok) throw new Error(`account data write failed: ${response.status}`);
    return { ok: true };
  },
  async remove(token) {
    const response = await fetch(path, {
      method: "DELETE",
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!response.ok) throw new Error(`account data deletion failed: ${response.status}`);
  }
});
