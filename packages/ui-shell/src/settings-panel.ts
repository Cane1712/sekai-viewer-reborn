/**
 * The settings panel the header's settings button opens below `sm`, shared so it looks the same
 * on every site. It is as wide as the phone up to 24rem, less a 0.5rem margin on each side, and
 * its end edge sits at the screen's end: `-end-5` reaches past the button through the header's
 * `mx-3`, its `px-2`, and the navbar's `px-2` (1.75rem) less that margin. Its height
 * leaves room for content-site's bottom navigation (header and navigation take about 10rem)
 * and is merely conservative elsewhere; it scrolls on short screens, and the rows are sized to
 * fit a typical phone without scrolling.
 */
export const MOBILE_SETTINGS_PANEL_CLASS =
  "dropdown-content z-130 -end-5 mt-3 w-[min(24rem,calc(100vw-1rem))] max-h-[calc(100dvh-10rem)] overflow-x-hidden overflow-y-auto overscroll-contain rounded-box border border-base-content/15 bg-(--archive-surface-overlay) p-2 shadow-md";

/** Stacks `SettingsRow`s, one per setting, with the panel's hairline between them. */
export const SETTINGS_ROWS_CLASS = "flex flex-col divide-y divide-base-content/12";
