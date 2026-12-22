import { prefs } from "#lib/prefs/prefs.svelte.js";
import { settingStorageKeys, writeStorage } from "#lib/prefs/prefs.js";
import { backupFileName, backupSettings, isBackup, toBackup } from "./local-data.js";
import { local } from "./local-store.svelte.js";

// Backup files (settings › Local data, Me, the bulk-add layer): one JSON file with the local data
// and this site's settings. Restoring merges: nothing already here is overwritten.

/** A stored setting; "" when storage cannot be read, so nothing is written over it. */
const storedSetting = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return "";
  }
};

const readSettings = (): Record<string, string> => {
  const settings: Record<string, string> = {};
  for (const key of settingStorageKeys) {
    try {
      const value = localStorage.getItem(key);
      if (value !== null) settings[key] = value;
    } catch {
      // Unreadable storage: the backup carries the local data only.
    }
  }
  return settings;
};

/** Downloads a backup file; returns its name and size in bytes. */
export const exportBackup = (now = Date.now()): { name: string; size: number } => {
  const name = backupFileName(now);
  const blob = new Blob([JSON.stringify(toBackup(local.data, readSettings(), now), null, 1)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { name, size: blob.size };
};

/**
 * Restores a backup file's text: merges its data into what is here, and takes its settings only
 * where none is set. Returns false when the text is not a backup.
 */
export const restoreBackup = (content: string): boolean => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return false;
  }
  if (!isBackup(parsed)) return false;
  local.merge(parsed);
  const settings = backupSettings(parsed);
  let changed = false;
  for (const key of settingStorageKeys) {
    const value = settings[key];
    if (value === undefined) continue;
    if (storedSetting(key) !== null) continue;
    writeStorage(key, value);
    changed = true;
  }
  if (changed) {
    prefs.load();
    prefs.syncedChanged();
  }
  return true;
};
