import { load as rebornLoad } from "#content/routes/virtual-live/[region]/[id]/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/virtual-live/[region]/[id]/$types.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = (event) => callRebornLoad<RebornData>(rebornLoad, event);
