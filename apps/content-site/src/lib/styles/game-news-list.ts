// Layout of the Game News list, shared by the news page and its loading placeholder so
// both keep the same geometry.

/** The list card: rows divided by hairlines inside one rounded shell. */
export const GAME_NEWS_LIST_CLASS =
  "content-card-shell divide-y divide-(--archive-border-subtle) overflow-hidden rounded-2xl border";

/** One row: the text cell, then the 44px open-original column. */
export const GAME_NEWS_ROW_CLASS =
  "grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-2 pe-2 sm:pe-3";

/** The text cell's columns: the tag chip, then the title and period. */
export const GAME_NEWS_ROW_BODY_CLASS =
  "grid min-h-11 grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3 py-3 ps-3 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-4 sm:ps-4";

/** The title and period; the period drops under the title on phones. */
export const GAME_NEWS_ROW_TEXT_CLASS =
  "grid min-w-0 gap-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4";

/** The previous / page label / next row under the list. */
export const GAME_NEWS_PAGINATION_CLASS = "flex items-center justify-center gap-3";
