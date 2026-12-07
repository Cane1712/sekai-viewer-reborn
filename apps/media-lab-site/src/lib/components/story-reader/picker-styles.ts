/**
 * Class strings shared by the story picker components, on the Archive
 * surface tokens used by the Media Lab home and Live2D list pages.
 */

export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** Primary section surface. */
export const panelClass =
  "rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default)";

/** Clickable panel tile or row with the shared hover border. */
export const tileClass = `${panelClass} transition-colors duration-150 hover:border-primary/50 motion-reduce:transition-none ${focusRing}`;

/** Dashed empty / no-match notice. */
export const emptyClass =
  "rounded-xl border border-dashed border-(--archive-border-default) px-4 py-6 text-sm text-(--archive-text-muted)";

/** Segmented control frame (sort, event type, unit filter). */
export const segmentGroupClass =
  "inline-flex max-w-full shrink-0 gap-0.5 overflow-x-auto rounded-xl border border-(--archive-border-subtle) bg-(--archive-surface-sunken) p-0.5";

/** One option of a segmented control; `active` marks the chosen one. */
export const segmentClass = (active: boolean): string =>
  `inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none ${
    active
      ? "bg-(--archive-surface-raised) text-(--archive-text-strong)"
      : "text-(--archive-text-muted) hover:text-(--archive-text-strong)"
  } ${focusRing}`;

/** Search input (daisyUI `input`, 44px). */
export const searchInputClass = "input min-h-11 w-full bg-(--archive-surface-default) ps-10";

/** Sunken placeholder tile behind missing artwork. */
export const placeholderClass =
  "flex items-center justify-center bg-(--archive-surface-sunken) text-(--archive-text-muted)";
