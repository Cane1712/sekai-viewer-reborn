// The account sync (DESIGN.md › Account): reads the account's document, works out the plan
// (`sync-doc.ts`), applies it here and writes the account when it is behind, with the revision it
// read so a write from another device in between is never overwritten (409: read again).
// Framework-free; `account.svelte.ts` wires it to the stores and the page.
import { firstLink, parseSyncDoc, reconcile, type Entries, type SyncDoc } from "./sync-doc.js";

export type Remote = { readonly doc: unknown; readonly revision: number };
/** `ok: false`: the account changed since it was read (409). */
export type PutResult = { readonly ok: boolean };

/** Neo's `/api/account/data`, which forwards to sekai-api's `/me/data`. */
export type SyncApi = {
  get(token: string, keepalive: boolean): Promise<Remote>;
  put(token: string, doc: SyncDoc, revision: number, keepalive: boolean): Promise<PutResult>;
};

/** This device's side: the stamped values, and how to take the account's. */
export type SyncSide = {
  entries(): Entries;
  apply(entries: Entries): void;
  readonly settingKeys: readonly string[];
};

export type SyncStatus = "idle" | "syncing" | "synced" | "failed";

export type EngineDeps = {
  readonly api: SyncApi;
  readonly side: SyncSide;
  /** The account this device last synced with (`neo_sync`), so a new one is joined, not replaced. */
  readonly linked: { read(): string | null; write(sub: string | null): void };
  readonly sub: string;
  readonly token: () => Promise<string | null>;
  readonly now: () => number;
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
  #timer: unknown = null;
  #lastRun = 0;
  #stopped = false;

  constructor(deps: EngineDeps) {
    this.#deps = deps;
  }

  /** Syncs now; a call during a sync runs once more after it. */
  run(keepalive = false): Promise<void> {
    if (this.#stopped) return Promise.resolve();
    if (this.#running) {
      this.#again = true;
      return this.#running;
    }
    this.#running = this.#loop(keepalive).finally(() => {
      this.#running = null;
    });
    return this.#running;
  }

  async #loop(keepalive: boolean): Promise<void> {
    do {
      this.#again = false;
      await this.#once(keepalive);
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
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const remote = await deps.api.get(token, keepalive);
        const remoteEntries = parseSyncDoc(remote.doc, deps.side.settingKeys);
        const plan =
          deps.linked.read() === deps.sub
            ? reconcile(deps.side.entries(), remoteEntries)
            : firstLink(deps.side.entries(), remoteEntries, deps.now());
        deps.side.apply(plan.apply);
        const written = plan.push
          ? await deps.api.put(token, plan.doc, remote.revision, keepalive)
          : { ok: true };
        if (written.ok) {
          deps.linked.write(deps.sub);
          deps.onStatus("synced", deps.now());
          return;
        }
      }
      deps.onStatus("failed", null);
    } catch {
      deps.onStatus("failed", null);
    }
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
      keepalive: keepalive && new TextEncoder().encode(body).byteLength <= KEEPALIVE_MAX_BYTES
    });
    if (response.status === 409) return { ok: false };
    if (response.status === 401) throw new Unauthorized();
    if (!response.ok) throw new Error(`account data write failed: ${response.status}`);
    return { ok: true };
  }
});
