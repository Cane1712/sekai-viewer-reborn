/**
 * Class strings shared by the Live2D and Chibi pages: the catalog lists
 * (category tabs, character chips, model rows) and the two studios (stage,
 * controls panel, status pill).
 */

export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export const getCatalogTabClass = (active: boolean): string =>
  `tab min-h-11 shrink-0 px-4 font-semibold ${active ? "tab-active text-(--archive-text-strong)" : "text-(--archive-text-muted)"} ${focusRing}`;

export const getCharacterChipClass = (active: boolean): string =>
  `btn h-11 min-h-11 gap-2 rounded-full ps-1.5 pe-3 font-semibold whitespace-nowrap ${active ? "btn-primary border-transparent text-primary-content" : "btn-ghost border-(--archive-border-subtle) text-(--archive-text-muted)"} ${focusRing}`;

/** The model row's frame alone, shared by the link and its loading placeholder. */
export const modelRowFrameClass =
  "flex min-h-11 items-center gap-3 rounded-xl border border-(--archive-border-subtle) bg-(--archive-surface-default) px-4 py-3";

export const modelRowLinkClass = `group ${modelRowFrameClass} transition-colors duration-150 hover:border-primary/50 motion-reduce:transition-none ${focusRing}`;

export const modelRowArrowClass =
  "size-5 shrink-0 text-(--archive-text-muted) transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary rtl:group-hover:-translate-x-0.5 motion-reduce:transition-none rtl:-scale-x-100";

/** Stage beside a controls column from `lg`; stacked below it. */
export const studioGridClass =
  "grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start";

/** Both runtimes draw on a transparent canvas, so the stage uses the sunken surface. */
export const studioStageClass =
  "relative aspect-4/5 min-h-88 w-full overflow-hidden rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-sunken) sm:aspect-4/3 sm:min-h-0";

/** Loading, unavailable, and error states drawn over the stage. */
export const studioStageOverlayClass =
  "absolute inset-0 grid place-items-center overflow-auto bg-(--archive-surface-sunken)/95 p-4";

export const studioPanelClass =
  "flex min-w-0 flex-col gap-3 rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default) p-4 sm:p-5";

/** Small caption pinned to the stage; it never takes pointer input from the stage. */
export const studioStageCaptionClass =
  "pointer-events-none min-w-0 rounded-lg bg-(--archive-surface-default)/85 px-3 py-1 text-xs text-(--archive-text-muted)";

export type StudioStatusTone = "loading" | "ready" | "unavailable" | "error";

const statusToneClasses: Record<StudioStatusTone, string> = {
  loading: "badge-info",
  ready: "badge-success",
  unavailable: "badge-warning",
  error: "badge-error"
};

/** The pill's text always names the state; the tone only supports it. */
export const getStudioStatusPillClass = (tone: StudioStatusTone): string =>
  `badge badge-soft h-8 gap-2 px-3 text-xs font-semibold ${statusToneClasses[tone]}`;
