// One page of the announcement list in a language (`?locale=` a classic locale, `?page=`). The
// list page asks for it in the browser once the visitor's language is known, so the HTML of
// the page itself stays the same for every visitor.
import { ANNOUNCEMENT_PAGE_SIZE, loadAnnouncementList } from "#classic/server/announcements.js";
import { readAnnouncementPage } from "../page-number";
import type { RequestHandler } from "./$types";

const LOCALE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

export const GET: RequestHandler = async ({ url }) => {
  const requested = url.searchParams.get("locale") ?? "en";
  const uiLocale = LOCALE.test(requested) ? requested : "en";
  const page = readAnnouncementPage(url.searchParams.get("page"));
  let complete = true;
  const result = await loadAnnouncementList({
    uiLocale,
    page,
    onIncomplete: () => {
      complete = false;
    }
  });
  return Response.json(
    { page, pageSize: ANNOUNCEMENT_PAGE_SIZE, announcements: result },
    {
      status: result.status === "error" ? 502 : 200,
      headers: {
        "cache-control":
          result.status === "ready" && complete ? "public, max-age=300" : "private, no-store"
      }
    }
  );
};
