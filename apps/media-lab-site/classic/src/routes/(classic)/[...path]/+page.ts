import { error } from "@sveltejs/kit";
import type { PageLoad } from "./$types";

// Without this route SvelteKit would render its 404 page outside the `(classic)` layout.
export const load: PageLoad = () => {
  error(404, "Not Found");
};
