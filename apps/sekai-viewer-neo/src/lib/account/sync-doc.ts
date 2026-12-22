// What follows the account (DESIGN.md › Account): every local data key and the account-level
// settings, each with the time it last changed. Pure; the engine is sync.ts.
import {
  emptyLocalData,
  localDataKeys,
  mergeBackup,
  parseStored,
  type LocalData
} from "#lib/local/local-data.js";
import { mergeKey, mergeRecord, same } from "./sync-merge.js";

export const SYNC_FORMAT = "sekai-viewer-neo-sync";
/**
 * Raise it with every new key, setting or accepted value: an older page still open would drop
 * what it does not know and write the rest back, which reads as a removal elsewhere.
 */
export const SYNC_VERSION = 1;
export const SETTINGS_KEY = "settings";

export type SyncKey = keyof LocalData | typeof SETTINGS_KEY;
export const syncKeys: readonly SyncKey[] = [...localDataKeys, SETTINGS_KEY];

/** A value and when it last changed (epoch ms; 0 for never). */
export type Stamped = { readonly value: unknown; readonly updatedAt: number };
export type Entries = Partial<Record<SyncKey, Stamped>>;

/** The document the account keeps (sekai-api `PUT /me/data`). */
export type SyncDoc = {
  readonly format: typeof SYNC_FORMAT;
  readonly version: typeof SYNC_VERSION;
  /**
   * Names this copy of the data. One the account starts anew gets another ID, so a device that
   * synced with the old one joins it instead of taking what is missing for removals.
   */
  readonly id: string;
  readonly keys: Entries;
};

/** A document read back; `id` is null when there is none to compare with. */
export type AccountCopy = { readonly id: string | null; readonly entries: Entries };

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

/** A document of a later version of Neo, which this one must not read or write. */
export class NewerDocument extends Error {}

/** The account's document read defensively: unknown keys and bad stamps are dropped. */
export const parseSyncDoc = (raw: unknown, settingKeys: readonly string[]): AccountCopy => {
  const doc = isRecord(raw) && raw.format === SYNC_FORMAT ? raw : {};
  if (typeof doc.version === "number" && doc.version > SYNC_VERSION) throw new NewerDocument();
  const keys = isRecord(doc.keys) ? doc.keys : {};
  const entries: Entries = {};
  for (const key of syncKeys) {
    const entry = keys[key];
    if (!isRecord(entry) || typeof entry.updatedAt !== "number") continue;
    if (!Number.isFinite(entry.updatedAt) || entry.updatedAt < 0) continue;
    entries[key] = { value: cleanValue(key, entry.value, settingKeys), updatedAt: entry.updatedAt };
  }
  return { id: typeof doc.id === "string" && doc.id !== "" ? doc.id : null, entries };
};

export const toSyncDoc = (id: string, entries: Entries): SyncDoc => ({
  format: SYNC_FORMAT,
  version: SYNC_VERSION,
  id,
  keys: entries
});

export type Plan = {
  /** What to change on this device, with the stamps to keep. */
  readonly apply: Entries;
  /** What both sides hold afterwards. */
  readonly entries: Entries;
  /** Whether the account is behind. */
  readonly push: boolean;
};

const stampOf = (entry: Stamped | undefined): number => entry?.updatedAt ?? 0;

const mergeSide = (
  key: SyncKey,
  base: unknown,
  here: Stamped | undefined,
  there: Stamped | undefined
): unknown => {
  const hereNewer = stampOf(here) > stampOf(there);
  if (key !== SETTINGS_KEY) {
    return mergeKey(key, { base, here: here?.value, there: there?.value, hereNewer });
  }
  return mergeRecord<string>({
    base: (base ?? {}) as Settings,
    here: (here?.value ?? {}) as Settings,
    there: (there?.value ?? {}) as Settings,
    hereNewer
  });
};

/**
 * Two sides that have synced before: what each changed since `base` (what the account held then)
 * is joined item by item (`sync-merge.ts`), so removals follow too. A value changed here gets a
 * stamp of its own, which tells other tabs that it is another one.
 */
export const reconcile = (base: Entries, local: Entries, remote: Entries): Plan => {
  const apply: Entries = {};
  const entries: Entries = {};
  let push = false;
  for (const key of syncKeys) {
    const here = local[key];
    const there = remote[key];
    // Never set on either side: nothing to keep.
    if (stampOf(here) === 0 && !there) continue;
    // Every write holds every key, so one the account lacks was not removed: this side's stays.
    const value = mergeSide(key, there ? base[key]?.value : undefined, here, there);
    const changed = !here || !same(value, here.value);
    const updatedAt = Math.max(stampOf(there), stampOf(here) + (changed ? 1 : 0));
    entries[key] = { value, updatedAt };
    if (changed) apply[key] = entries[key];
    if (!there || !same(value, there.value)) push = true;
  }
  return { apply, entries, push };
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
  return { apply: entries, entries, push: true };
};
