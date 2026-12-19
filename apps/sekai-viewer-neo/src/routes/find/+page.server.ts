import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

// Find became the library's All tab; old links and saved searches keep their conditions.
export const load: PageServerLoad = ({ url }) => redirect(308, `/library${url.search}`);
