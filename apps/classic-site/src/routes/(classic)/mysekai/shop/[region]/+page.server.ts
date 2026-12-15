import { load as rebornLoad } from "#content/routes/mysekai/shop/[region]/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/mysekai/shop/[region]/$types.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = (event) => callRebornLoad<RebornData>(rebornLoad, event);
