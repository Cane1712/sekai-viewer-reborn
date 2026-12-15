// The server renders the English list for every visitor, so the page stays the same for
// everyone; the page then asks `./data` for the visitor's language.
import { ANNOUNCEMENT_PAGE_SIZE, loadAnnouncementList } from "#classic/server/announcements.js";
import { readAnnouncementPage } from "./page-number";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ url }) => {
  const page = readAnnouncementPage(url.searchParams.get("page"));
  const announcements = await loadAnnouncementList({ uiLocale: "en", page });
  return { page, pageSize: ANNOUNCEMENT_PAGE_SIZE, announcements };
};
