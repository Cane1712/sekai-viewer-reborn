// One announcement from the Strapi backend, its translators and the read-only comments. The
// same for every visitor.
import { error } from "@sveltejs/kit";
import { loadAnnouncement } from "#classic/server/announcements.js";
import { loadAnnouncementTranslators, loadComments } from "#classic/server/strapi-comments.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params }) => {
  const result = await loadAnnouncement(params.id);
  if (result.status === "not-found") error(404, "Not Found");
  const ready = result.status === "ready";
  return {
    result,
    // Both stream after first paint; neither rejects.
    translators: ready ? loadAnnouncementTranslators(params.id) : Promise.resolve([]),
    comments: ready ? loadComments("announcement", params.id) : null
  };
};
