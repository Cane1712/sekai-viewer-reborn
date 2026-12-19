import { masterApi, optional, pageRegion } from "#lib/server/api.js";
import { loadBirthdays } from "#lib/server/loaders/me.js";
import type { PageServerLoad } from "./$types";

// The visitor's own data is in the browser; the page loads only what is the same for everyone.
export const load: PageServerLoad = async ({ url, fetch }) => {
  const region = pageRegion(url);
  const birthdays = await optional(() => loadBirthdays(masterApi(fetch), region));
  return { region, birthdays: birthdays ?? {} };
};
