// The "list mode" setting: infinite scroll or numbered pages. It is saved in localStorage, which
// the server cannot read, so a server render shows numbered pages only when the URL has `?page=`.

export const CLASSIC_LIST_MODES = ["infinite", "pages"] as const;
export type ClassicListMode = (typeof CLASSIC_LIST_MODES)[number];

export const LIST_MODE_STORAGE_KEY = "content_site_list_mode";
export const DEFAULT_LIST_MODE: ClassicListMode = "infinite";

export const parseListMode = (value: unknown): ClassicListMode =>
  value === "pages" ? "pages" : DEFAULT_LIST_MODE;

export const readListMode = (): ClassicListMode => {
  try {
    return parseListMode(localStorage.getItem(LIST_MODE_STORAGE_KEY));
  } catch {
    return DEFAULT_LIST_MODE;
  }
};

class ListModeSetting {
  /** The saved mode; `infinite` until the browser has read it. */
  mode = $state<ClassicListMode>(DEFAULT_LIST_MODE);
  loaded = $state(false);

  /** Reads the saved mode once in the browser; later calls do nothing. */
  load = (): void => {
    if (this.loaded || typeof window === "undefined") return;
    this.mode = readListMode();
    this.loaded = true;
    window.addEventListener("storage", (event) => {
      if (event.key === LIST_MODE_STORAGE_KEY) this.mode = parseListMode(event.newValue);
    });
  };

  set = (mode: ClassicListMode): void => {
    this.mode = mode;
    this.loaded = true;
    try {
      localStorage.setItem(LIST_MODE_STORAGE_KEY, mode);
    } catch {
      // Storage can be unavailable; the choice still applies to this tab.
    }
  };
}

/** The one list mode setting of this tab. Only the browser ever changes it. */
export const listModeSetting = new ListModeSetting();
