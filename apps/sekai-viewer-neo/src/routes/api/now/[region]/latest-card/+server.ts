import { json } from "@sveltejs/kit";
import { isCharacterId } from "@platform/sekai-domain";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import { fetchCardPage } from "#lib/server/loaders/cards.js";
import type { RequestHandler } from "./$types";

/** A character's newest released card, for Now › Your oshi (the oshi is local). */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const character = Number(url.searchParams.get("character"));
  if (!isCharacterId(character)) return json(null, { status: 400 });
  const page = await withApi(() =>
    fetchCardPage(masterApi(fetch), region, { character: [character], pageSize: 5 })
  );
  const now = Date.now();
  setHeaders({ "cache-control": "public, max-age=600" });
  return json(page.items.find((card) => card.releaseAt === null || card.releaseAt <= now) ?? null);
};
