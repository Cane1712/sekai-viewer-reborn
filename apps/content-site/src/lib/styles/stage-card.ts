// The "stage" card: large art behind a start-side text column, shared by the home page's
// current-event card and the event, gacha, card, and music detail heroes (and their loading
// placeholders), so every stage keeps the same geometry and scrim.

/** The stage card itself. */
export const STAGE_CARD_CLASS =
  "relative isolate overflow-hidden rounded-3xl border border-(--archive-border-subtle) bg-(--archive-surface-default)";

/** Where the backdrop art sits: a 224px block above the content on phones, behind it from `md`. */
export const STAGE_BACKDROP_FRAME_CLASS =
  "absolute inset-x-0 top-0 -z-10 h-56 md:inset-y-0 md:h-auto";

/** The decorative backdrop art. */
export const STAGE_BACKDROP_CLASS = `pointer-events-none ${STAGE_BACKDROP_FRAME_CLASS}`;

/** The start-to-end scrim over the backdrop; it flips in RTL. */
export const STAGE_SCRIM_CLASS =
  "absolute inset-0 bg-linear-to-b from-transparent from-50% to-(--archive-surface-default) md:from-(--archive-surface-default) md:from-0% md:via-(--archive-surface-default)/85 md:via-32% md:to-transparent md:to-78% ltr:md:bg-linear-to-r rtl:md:bg-linear-to-l";

/** The bottom scrim from `md`, under the lowest rows of the content. */
export const STAGE_BOTTOM_SCRIM_CLASS =
  "absolute inset-0 hidden bg-linear-to-t from-(--archive-surface-default)/75 to-transparent to-40% md:block";

/** The stage's inner padding, shared by the compact heroes without a backdrop. */
export const STAGE_PADDING_CLASS = "p-4 md:px-8 md:pt-7 md:pb-6";

/** The page `h1` in every detail hero. */
export const STAGE_TITLE_CLASS =
  "text-2xl/tight font-extrabold tracking-tight wrap-break-word text-(--archive-text-strong) md:text-3xl/tight";

/** The content column. */
export const STAGE_CONTENT_CLASS =
  "flex flex-col gap-3 p-4 md:max-w-140 md:gap-4 md:px-8 md:pt-7 md:pb-6";

/** Added to the content column when the backdrop art is shown. */
export const STAGE_CONTENT_ART_CLASS = "pt-44 md:min-h-100";

/** A detail stage without art: an image block beside the text from `lg` (the banner layout). */
export const STAGE_CONTENT_MEDIA_CLASS =
  "grid gap-4 p-4 md:px-8 md:pt-7 md:pb-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-center lg:gap-6";

/** The banner in the banner layout: its own size, at most 488px wide. */
export const STAGE_BANNER_CLASS =
  "aspect-488/208 w-full max-w-122 overflow-hidden rounded-xl bg-(--archive-surface-sunken)";

/** The event or gacha logo over the art. */
export const STAGE_LOGO_CLASS = "-ms-2 h-auto w-52 max-w-[78%] drop-shadow-md md:-ms-3 md:w-75";

/** The music stage: the square jacket above the text on phones, beside it from `md`. */
export const STAGE_CONTENT_JACKET_CLASS =
  "grid gap-4 p-4 md:grid-cols-[16rem_minmax(0,1fr)] md:items-end md:gap-6 md:px-8 md:pt-7 md:pb-6 lg:grid-cols-[20rem_minmax(0,1fr)]";

/**
 * The music stage's scrim over its jacket backdrop: the jacket and the text both sit on the
 * start side, so from `md` the surface holds further across the card and never fades to
 * transparent, keeping the text column clear of bare art. Phones use the shared scrim.
 */
export const STAGE_JACKET_SCRIM_CLASS =
  "absolute inset-0 bg-linear-to-b from-transparent from-50% to-(--archive-surface-default) md:from-(--archive-surface-default) md:from-0% md:via-(--archive-surface-default)/85 md:via-40% md:to-(--archive-surface-default)/50 ltr:md:bg-linear-to-r rtl:md:bg-linear-to-l";

/** The square jacket: at most 20rem (320px), well below its 740px source. */
export const STAGE_JACKET_CLASS = "mx-auto aspect-square w-full max-w-80 md:mx-0";

/** The gallery button in the stage's top inline-end corner, readable over art. */
export const STAGE_GALLERY_BUTTON_CLASS =
  "btn btn-sm min-h-11 gap-1.5 border-(--archive-border-default) bg-(--archive-surface-raised)/85 px-3 text-xs font-semibold text-(--archive-text-default) shadow-none";
