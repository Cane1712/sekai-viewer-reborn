/** Archive surface class strings shared by the StoryReader reader pages. */

export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** Primary section surface. */
export const panelClass =
  "rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default)";

/** Small panel heading. */
export const panelHeadingClass = "text-sm font-bold text-(--archive-text-strong)";

/** Contained field inside a panel or between reading rows. */
export const insetClass = "rounded-xl bg-(--archive-surface-sunken)";

/** Neutral page alert; status alerts add their daisyUI status class. */
export const alertClass = "alert alert-soft rounded-2xl";

/** Neutral alert surface for states that are not a warning or an error. */
export const neutralAlertClass = `${alertClass} border-(--archive-border-subtle) bg-(--archive-surface-default) text-(--archive-text-default)`;
