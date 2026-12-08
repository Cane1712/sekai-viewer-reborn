// Layout of the card list's agenda and comfy views, shared by `CardListCard` and the card
// list's loading placeholders so both keep the same geometry.

/** Agenda: the card's minimum height. */
export const CARD_LIST_AGENDA_CARD_CLASS = "min-h-34";

/** Agenda: the thumbnail column beside the copy. */
export const CARD_LIST_AGENDA_ROW_CLASS =
  "grid grid-cols-[8rem_1fr] gap-3 p-3 sm:grid-cols-[12rem_1fr] sm:gap-4";

/** Agenda: the normal and trained thumbnails. */
export const CARD_LIST_AGENDA_THUMBS_CLASS = "grid grid-cols-2 gap-2 self-center";

/** Agenda: the badges, title, character, and release date. */
export const CARD_LIST_AGENDA_COPY_CLASS =
  "flex min-w-0 flex-col justify-center gap-2 border-l border-(--archive-border-subtle) pl-3 sm:pl-4";

/** Comfy: the centred tile body. */
export const CARD_LIST_COMFY_BODY_CLASS = "card-body items-center gap-3 p-3 sm:p-4 text-center";

/** Comfy: the normal and trained thumbnails. */
export const CARD_LIST_COMFY_THUMBS_CLASS = "grid w-full max-w-34 grid-cols-2 gap-2";
