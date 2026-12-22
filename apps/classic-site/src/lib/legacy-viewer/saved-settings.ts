/** The localStorage object of the original viewer's settings; the LLM settings share it. */
export const LEGACY_SETTINGS_STORAGE_KEY = "settings";

/**
 * Brings a field of the original viewer's settings, where they exist, up to a choice made here.
 * Theme and language are kept only in cookies on this site, and a browser may drop those early
 * (Safari after a week without a visit): the import would then bring the old choice back.
 */
export const updateLegacySetting = (field: "displayMode" | "lang", value: string): void => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(LEGACY_SETTINGS_STORAGE_KEY) ?? "null");
    if (saved === null || typeof saved !== "object" || !(field in saved)) return;
    localStorage.setItem(LEGACY_SETTINGS_STORAGE_KEY, JSON.stringify({ ...saved, [field]: value }));
  } catch {
    // Storage is unavailable or holds something else: there is nothing to import later either.
  }
};
