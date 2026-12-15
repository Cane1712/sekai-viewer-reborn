// Neither Reborn load reads a cookie, so the page stays the same for every visitor.
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import { load as rebornCatalogLoad } from "#media-lab/routes/chibi/+page.server.js";
import { load as rebornModelLoad } from "#media-lab/routes/chibi/[modelName]/+page.server.js";
import type { PageServerData as RebornCatalogData } from "#media-lab-types/chibi/$types.js";
import type { PageServerData as RebornModelData } from "#media-lab-types/chibi/[modelName]/$types.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const model = await callRebornLoad<RebornModelData>(rebornModelLoad, event);
  const { catalog } = await callRebornLoad<RebornCatalogData>(rebornCatalogLoad, event);
  return { ...model, catalog };
};
