// The Library's tab memory for this visit (`sessionStorage`, so a reload keeps it and a new tab
// of the browser starts fresh). It is read after the first render, so the server and the first
// render show tab addresses from the page's own address alone.
import { emptyMemory, rememberVisit, type LibraryMemory } from "./library-memory.js";

const KEY = "neo_library_tabs";

const read = (): LibraryMemory => {
  if (typeof window === "undefined") return emptyMemory;
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (typeof value !== "object" || value === null) return emptyMemory;
    const { shared, tabs } = value as Partial<LibraryMemory>;
    const text = (v: unknown): string | null => (typeof v === "string" ? v : null);
    return {
      shared: {
        characters: Array.isArray(shared?.characters)
          ? shared.characters.filter((id): id is number => Number.isSafeInteger(id))
          : [],
        attr: text(shared?.attr),
        unit: text(shared?.unit),
        q: text(shared?.q) ?? ""
      },
      tabs: Object.fromEntries(
        Object.entries(typeof tabs === "object" && tabs !== null ? tabs : {}).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string"
        )
      )
    };
  } catch {
    return emptyMemory;
  }
};

// Empty until the browser records the first visit, so the first render matches the server's.
let stored = $state<LibraryMemory>(emptyMemory);
let serialized: string | null = null;

export const libraryMemory = (): LibraryMemory => stored;

/** Records a visit to the Library address `params` (in the browser, after rendering). */
export const recordLibraryVisit = (params: URLSearchParams): void => {
  const next = rememberVisit(serialized === null ? read() : stored, params);
  const text = JSON.stringify(next);
  if (text === serialized) return;
  serialized = text;
  stored = next;
  try {
    sessionStorage.setItem(KEY, text);
  } catch {
    // Storage full or blocked: the memory lasts until the page closes.
  }
};
