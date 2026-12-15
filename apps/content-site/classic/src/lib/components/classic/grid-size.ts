// List items are sized as a share of 12 columns per breakpoint, each breakpoint inheriting the
// next smaller one. These helpers turn that into column counts.

export type GridSize = 1 | 2 | 3 | 4 | 6 | 12;
export const GRID_BREAKPOINTS = ["xs", "sm", "md", "lg", "xl"] as const;
export type GridBreakpoint = (typeof GRID_BREAKPOINTS)[number];
export type GridSizeOptions = Partial<Record<GridBreakpoint, GridSize>>;

/** The default when a list gives no sizes: one per row on phones, three from md. */
export const DEFAULT_GRID_SIZE: GridSizeOptions = { xs: 12, md: 4 };

/** Every breakpoint's size, inherited upward from `xs` (12 when unset). */
export const completeGridSize = (
  sizes: GridSizeOptions = DEFAULT_GRID_SIZE
): Record<GridBreakpoint, GridSize> => {
  const complete = {} as Record<GridBreakpoint, GridSize>;
  let previous: GridSize = 12;
  for (const breakpoint of GRID_BREAKPOINTS) {
    previous = sizes[breakpoint] ?? previous;
    complete[breakpoint] = previous;
  }
  return complete;
};

/** Items per row at each breakpoint. */
export const gridColumns = (sizes?: GridSizeOptions): Record<GridBreakpoint, number> => {
  const complete = completeGridSize(sizes);
  return Object.fromEntries(
    GRID_BREAKPOINTS.map((breakpoint) => [breakpoint, 12 / complete[breakpoint]])
  ) as Record<GridBreakpoint, number>;
};

/** CSS custom properties `--cv-cols-<breakpoint>` for a list grid's inline style. */
export const gridColumnStyle = (sizes?: GridSizeOptions): string => {
  const columns = gridColumns(sizes);
  return GRID_BREAKPOINTS.map(
    (breakpoint) => `--cv-cols-${breakpoint}: ${columns[breakpoint]}`
  ).join("; ");
};

/** The most items any breakpoint puts in one row. */
export const maxGridColumns = (sizes?: GridSizeOptions): number =>
  Math.max(...Object.values(gridColumns(sizes)));
