// A row of a `RowList` that is one line of content: icon or thumbnail, text, value or ›.

/** md: 48 px; lg: 56 px (a row with a thumbnail or two lines); xl: 64 px. */
export type RowHeight = "md" | "lg" | "xl";

const heights: Record<RowHeight, string> = { md: "min-h-12", lg: "min-h-14", xl: "min-h-16" };

/** The row's look; `link` adds the hover color of a row that opens something. */
export const rowClass = (height: RowHeight = "lg", link = false): string =>
  `flex ${heights[height]} items-center gap-3 bg-surf px-3 py-2${link ? " hover:text-hi" : ""}`;
