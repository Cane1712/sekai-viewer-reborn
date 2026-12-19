import { browser } from "$app/env";

// The reader's own settings: voice on or off, the mode (the text, the stage, or both side by
// side on desktops), Auto (kept, as the game keeps it; it starts on its own only on the stage),
// and whether the stage goes on to the next chapter when one ends. Kept on this device (localStorage `neo_reader`) so every chapter opens the
// way the visitor left the last one. The text size is a site setting (`prefs.storyFontSize`,
// Settings › Reading).

const STORAGE_KEY = "neo_reader";

export const readerModes = ["text", "side", "stage"] as const;
export type ReaderMode = (typeof readerModes)[number];

type ReaderSettings = { voice: boolean; mode: ReaderMode; auto: boolean; consecutive: boolean };

const defaults: ReaderSettings = { voice: true, mode: "text", auto: false, consecutive: false };

const read = (): ReaderSettings => {
  const fallback = defaults;
  if (!browser) return fallback;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof raw !== "object" || raw === null) return fallback;
    const value = raw as Partial<ReaderSettings>;
    return {
      voice: typeof value.voice === "boolean" ? value.voice : fallback.voice,
      auto: typeof value.auto === "boolean" ? value.auto : fallback.auto,
      consecutive:
        typeof value.consecutive === "boolean" ? value.consecutive : fallback.consecutive,
      mode: readerModes.includes(value.mode as ReaderMode)
        ? (value.mode as ReaderMode)
        : fallback.mode
    };
  } catch {
    return fallback;
  }
};

class ReaderSettingsState {
  current = $state<ReaderSettings>({ ...defaults });
  #loaded = false;

  /** Reads the saved settings once, in the browser (after hydration, so the server's match). */
  load(): void {
    if (this.#loaded || !browser) return;
    this.#loaded = true;
    this.current = read();
  }

  set<K extends keyof ReaderSettings>(key: K, value: ReaderSettings[K]): void {
    this.current[key] = value;
    if (!browser) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // Storage full or blocked: the change lasts this visit.
    }
  }
}

export const readerSettings = new ReaderSettingsState();
