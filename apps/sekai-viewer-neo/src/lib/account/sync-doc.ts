// What follows the account (DESIGN.md › Account): every local data key and the account-level
// settings, each with the time it last changed. Pure; the engine is sync.svelte.ts.
import {
  emptyLocalData,
  localDataKeys,
  mergeBackup,
  parseStored,
  type LocalData
} from "#lib/local/local-data.js";

export const SYNC_FORMAT = "sekai-viewer-neo-sync";
export const SETTINGS_KEY = "settings";

export type SyncKey = keyof LocalData | typeof SETTINGS_KEY;
export const syncKeys: readonly SyncKey[] = [...localDataKeys, SETTINGS_KEY];

/** A value and when it last changed (epoch ms; 0 for never). */
export type Stamped = { readonly value: unknown; readonly updatedAt: number };
export type Entries = Partial<Record<SyncKey, Stamped>>;

/** The document the account keeps (sekai-api `PUT /me/data`). */
export type SyncDoc = {
  readonly format: typeof SYNC_FORMAT;
  readonly version: 1;
  readonly keys: Entries;
};

/** Settings as storage key → stored string. */
export type Settings = Record<string, string>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Only string values of the allowed storage keys. */
export const parseSettings = (raw: unknown, allowed: readonly string[]): Settings =>
  isRecord(raw)
    ? Object.fromEntries(
        Object.entries(raw).filter(
          (entry): entry is [string, string] =>
            allowed.includes(entry[0]) && typeof entry[1] === "string"
        )
      )
    : {};

/** A stored value checked like a backup's: malformed parts fall back to their defaults. */
const cleanValue = (key: SyncKey, raw: unknown, settingKeys: readonly string[]): unknown =>
  key === SETTINGS_KEY ? parseSettings(raw, settingKeys) : parseStored(key, raw);

/** The account's document read defensively: unknown keys and bad stamps are dropped. */
export const parseSyncDoc = (raw: unknown, settingKeys: readonly string[]): Entries => {
  const keys = isRecord(raw) && raw.format === SYNC_FORMAT && isRecord(raw.keys) ? raw.keys : {};
  const entries: Entries = {};
  for (const key of syncKeys) {
    const entry = keys[key];
    if (!isRecord(entry) || typeof entry.updatedAt !== "number") continue;
    if (!Number.isFinite(entry.updatedAt) || entry.updatedAt < 0) continue;
    entries[key] = { value: cleanValue(key, entry.value, settingKeys), updatedAt: entry.updatedAt };
  }
  return entries;
};

export const toSyncDoc = (entries: Entries): SyncDoc => ({
  format: SYNC_FORMAT,
  version: 1,
  keys: entries
});

export type Plan = {
  /** What to change on this device, with the stamps to keep. */
  readonly apply: Entries;
  /** The document the account should hold afterwards. */
  readonly doc: SyncDoc;
  /** Whether the account is behind this device. */
  readonly push: boolean;
};

const stampOf = (entry: Stamped | undefined): number => entry?.updatedAt ?? 0;

/**
 * Two sides after this device has synced with the account before: for each key, the newer
 * change wins, so removals follow too. A tie keeps the account's value.
 */
export const reconcile = (local: Entries, remote: Entries): Plan => {
  const apply: Entries = {};
  const merged: Entries = {};
  let push = false;
  for (const key of syncKeys) {
    const here = local[key];
    const there = remote[key];
    if (there && stampOf(there) >= stampOf(here)) {
      merged[key] = there;
      if (stampOf(there) > stampOf(here)) apply[key] = there;
    } else if (here && here.updatedAt > 0) {
      merged[key] = here;
      push = true;
    }
  }
  return { apply, doc: toSyncDoc(merged), push };
};

/**
 * The first sync of this device with an account: nothing is lost. Local data joins like a
 * restored backup (lists join, the newer dated record wins); a setting keeps this device's value
 * and takes the account's where this device has none. Everything is stamped `now` and pushed.
 */
export const firstLink = (local: Entries, remote: Entries, now: number): Plan => {
  const current = emptyLocalData() as Record<string, unknown>;
  for (const key of localDataKeys) {
    if (local[key]) current[key] = parseStored(key, local[key].value);
  }
  const accountData = Object.fromEntries(
    localDataKeys.flatMap((key) => (remote[key] ? [[key, remote[key].value]] : []))
  );
  const joined = mergeBackup(current as LocalData, accountData);
  const settings = {
    ...(remote[SETTINGS_KEY]?.value as Settings | undefined),
    ...(local[SETTINGS_KEY]?.value as Settings | undefined)
  };
  const entries: Entries = { [SETTINGS_KEY]: { value: settings, updatedAt: now } };
  for (const key of localDataKeys) entries[key] = { value: joined[key], updatedAt: now };
  return { apply: entries, doc: toSyncDoc(entries), push: true };
};
