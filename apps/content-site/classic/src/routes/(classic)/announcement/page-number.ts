/** The 1-based list page of `?page=`; anything else is the first page. */
export const readAnnouncementPage = (value: string | null): number => {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1;
};
