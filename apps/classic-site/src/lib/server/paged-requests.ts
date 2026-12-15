// Reading the remaining pages of a paged master API list once its first page has answered.

/** Page requests in flight at once for one list, so a long list does not arrive as one burst. */
const PAGE_CONCURRENCY = 5;

/** A `total_pages` value as a page count; `null` when it is not a positive integer. */
export const readTotalPages = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;

/**
 * Pages 2 to `totalPages`, a few at a time, in page order. Rejects when one page fails, or when
 * the list has more than `maxPages` pages, since either answer would be an incomplete list.
 */
export const fetchRemainingPages = async <T>(
  totalPages: number,
  maxPages: number,
  fetchPage: (page: number) => Promise<T>
): Promise<T[]> => {
  if (totalPages > maxPages) throw new Error(`The list has more than ${maxPages} pages.`);
  const pages = Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) => index + 2);
  const results: T[] = new Array(pages.length);
  let next = 0;
  let failed = false;
  const worker = async (): Promise<void> => {
    while (!failed && next < pages.length) {
      const index = next++;
      try {
        results[index] = await fetchPage(pages[index]!);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PAGE_CONCURRENCY, pages.length) }, worker));
  return results;
};
