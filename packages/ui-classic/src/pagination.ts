// The item list of MUI's usePagination: boundary pages, sibling pages and ellipses.

export type PaginationItem =
  | { type: "page"; page: number; selected: boolean }
  | { type: "start-ellipsis" }
  | { type: "end-ellipsis" }
  | { type: "first" | "previous" | "next" | "last"; page: number; disabled: boolean };

export type PaginationOptions = {
  count: number;
  page: number;
  siblingCount?: number;
  boundaryCount?: number;
  showFirstButton?: boolean;
  showLastButton?: boolean;
  hidePrevButton?: boolean;
  hideNextButton?: boolean;
};

const range = (start: number, end: number): number[] =>
  Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index);

export const buildPagination = ({
  count,
  page,
  siblingCount = 1,
  boundaryCount = 1,
  showFirstButton = false,
  showLastButton = false,
  hidePrevButton = false,
  hideNextButton = false
}: PaginationOptions): PaginationItem[] => {
  const startPages = range(1, Math.min(boundaryCount, count));
  const endPages = range(Math.max(count - boundaryCount + 1, boundaryCount + 1), count);
  const siblingsStart = Math.max(
    Math.min(page - siblingCount, count - boundaryCount - siblingCount * 2 - 1),
    boundaryCount + 2
  );
  const siblingsEnd = Math.min(
    Math.max(page + siblingCount, boundaryCount + siblingCount * 2 + 2),
    endPages.length > 0 ? endPages[0] - 2 : count - 1
  );

  const pages: (number | "start-ellipsis" | "end-ellipsis")[] = [
    ...startPages,
    ...(siblingsStart > boundaryCount + 2
      ? ["start-ellipsis" as const]
      : boundaryCount + 1 < count - boundaryCount
        ? [boundaryCount + 1]
        : []),
    ...range(siblingsStart, siblingsEnd),
    ...(siblingsEnd < count - boundaryCount - 1
      ? ["end-ellipsis" as const]
      : count - boundaryCount > boundaryCount
        ? [count - boundaryCount]
        : []),
    ...endPages
  ];

  const items: PaginationItem[] = [];
  if (showFirstButton) items.push({ type: "first", page: 1, disabled: page <= 1 });
  if (!hidePrevButton) items.push({ type: "previous", page: page - 1, disabled: page <= 1 });
  for (const entry of pages) {
    items.push(
      typeof entry === "number"
        ? { type: "page", page: entry, selected: entry === page }
        : entry === "start-ellipsis"
          ? { type: "start-ellipsis" }
          : { type: "end-ellipsis" }
    );
  }
  if (!hideNextButton) items.push({ type: "next", page: page + 1, disabled: page >= count });
  if (showLastButton) items.push({ type: "last", page: count, disabled: page >= count });
  return items;
};
