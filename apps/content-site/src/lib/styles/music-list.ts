// Layout of the song list, shared by the list page, `MusicListCard`, and the list's loading
// placeholders so both keep the same geometry.

/** Grid view: two to six columns of jacket tiles. */
export const MUSIC_LIST_GRID_CLASS =
  "grid grid-cols-2 items-stretch gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6";

/** Agenda view: one column, two from `md`, three from `xl`. */
export const MUSIC_LIST_AGENDA_GRID_CLASS =
  "grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3";

/** Agenda row: the square jacket beside the copy. */
export const MUSIC_LIST_AGENDA_ROW_CLASS =
  "grid grid-cols-[5.5rem_1fr] items-center gap-3 p-3 sm:grid-cols-[6.5rem_1fr]";
