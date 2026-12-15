import { error } from "@sveltejs/kit";
import type { PageLoad } from "./$types";

// Without this route an unknown path would render SvelteKit's error page outside the
// `(classic)` layout.
export const load: PageLoad = () => {
  error(404, "Not Found");
};
