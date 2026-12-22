import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

// Media Lab's chibi list: models open from their character.
export const load: PageServerLoad = () => redirect(308, "/characters");
