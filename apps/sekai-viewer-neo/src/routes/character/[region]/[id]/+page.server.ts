import { redirect } from "@sveltejs/kit";
import { isCharacterId, isRegion } from "@platform/sekai-domain";
import type { PageServerLoad } from "./$types";

// The old site's character page: the character on Neo's Characters entry.
export const load: PageServerLoad = ({ params }) => {
  const query = new URLSearchParams();
  const id = Number(params.id);
  if (isCharacterId(id)) query.set("c", String(id));
  if (isRegion(params.region)) query.set("region", params.region);
  const search = query.toString();
  redirect(308, search ? `/characters?${search}` : "/characters");
};
