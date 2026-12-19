import { navEntries, type NavId } from "#lib/nav.js";
import type { LayerId } from "#lib/layers/layers.js";

// Desktop keyboard shortcuts (DESIGN.md › Keyboard). Only established web conventions (`/` and
// Ctrl K / ⌘K for search, `?` for help, Esc) or keys that follow a visible order (1–4, the
// entries top to bottom), so they mean the same in every interface language. Single keys are
// ignored while the visitor types and can be turned off (WCAG 2.1.4); Ctrl K / ⌘K always works.

export type ShortcutAction =
  | { readonly type: "focus-search" }
  | { readonly type: "go"; readonly id: NavId }
  | { readonly type: "open-layer"; readonly id: LayerId };

export type ShortcutKey = {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey?: boolean;
  /** The event comes from a text field, a select or an editable element. */
  readonly typing: boolean;
};

export type ShortcutOptions = {
  /** settings › Keyboard › Single-key shortcuts. */
  readonly singleKeys: boolean;
};

/** The modifier shortcut for search, as the help layer shows it on this platform. */
export const searchChord = (isApple: boolean): readonly string[] =>
  isApple ? ["⌘", "K"] : ["Ctrl", "K"];

/** The shortcut list the help layer shows, in its order. `single`: a single-key shortcut. */
export const shortcutList: readonly {
  readonly keys: readonly string[] | "search-chord";
  readonly labelKey: string;
  readonly single: boolean;
}[] = [
  { keys: ["/"], labelKey: "shortcuts.focusSearch", single: true },
  { keys: "search-chord", labelKey: "shortcuts.focusSearch", single: false },
  ...navEntries.map((entry, index) => ({
    keys: [String(index + 1)],
    labelKey: entry.labelKey,
    single: true
  })),
  { keys: ["?"], labelKey: "shortcuts.title", single: true },
  { keys: ["Esc"], labelKey: "shortcuts.closeLayer", single: false }
];

/** Whether a keyboard event target takes text, so shortcuts must leave its keys alone. */
export const isTypingTarget = (target: EventTarget | null): boolean => {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (!(target instanceof HTMLInputElement)) return false;
  return !["button", "checkbox", "radio", "range", "reset", "submit", "color"].includes(
    target.type
  );
};

/** The action of a key press, or null. */
export const matchShortcut = (
  input: ShortcutKey,
  options: ShortcutOptions
): ShortcutAction | null => {
  if (
    (input.ctrlKey || input.metaKey) &&
    !input.altKey &&
    !input.shiftKey &&
    input.key.toLowerCase() === "k"
  ) {
    return { type: "focus-search" };
  }
  if (!options.singleKeys || input.typing || input.ctrlKey || input.metaKey || input.altKey) {
    return null;
  }
  if (input.key === "/") return { type: "focus-search" };
  if (input.key === "?") return { type: "open-layer", id: "shortcuts" };
  if (/^[1-9]$/.test(input.key)) {
    const entry = navEntries[Number(input.key) - 1];
    return entry ? { type: "go", id: entry.id } : null;
  }
  return null;
};
