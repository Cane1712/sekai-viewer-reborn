// The home page's current-event stage, shared by `CurrentEventCard` and its loading
// placeholder on the home page so both keep the same geometry.

/** The stage card itself. */
export const CURRENT_EVENT_STAGE_CLASS =
  "relative isolate overflow-hidden rounded-3xl border border-(--archive-border-subtle) bg-(--archive-surface-default)";

/** The backdrop art: a 224px block above the content on phones, behind it from `md`. */
export const CURRENT_EVENT_BACKDROP_CLASS =
  "pointer-events-none absolute inset-x-0 top-0 -z-10 h-56 md:inset-y-0 md:h-auto";

/** The start-to-end scrim over the backdrop; it flips in RTL. */
export const CURRENT_EVENT_SCRIM_CLASS =
  "absolute inset-0 bg-linear-to-b from-transparent from-50% to-(--archive-surface-default) md:from-(--archive-surface-default) md:from-0% md:via-(--archive-surface-default)/85 md:via-32% md:to-transparent md:to-78% ltr:md:bg-linear-to-r rtl:md:bg-linear-to-l";

/** The bottom scrim from `md`, under the progress row and actions. */
export const CURRENT_EVENT_BOTTOM_SCRIM_CLASS =
  "absolute inset-0 hidden bg-linear-to-t from-(--archive-surface-default)/75 to-transparent to-40% md:block";

/** The content column. */
export const CURRENT_EVENT_CONTENT_CLASS =
  "flex flex-col gap-3 p-4 md:max-w-140 md:gap-4 md:px-8 md:pt-7 md:pb-6";

/** Added to the content column when the backdrop art is shown. */
export const CURRENT_EVENT_CONTENT_ART_CLASS = "pt-44 md:min-h-100";
