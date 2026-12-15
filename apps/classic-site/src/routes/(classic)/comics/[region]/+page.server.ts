// The whole list, streamed; the page filters, sorts and pages it.
import { load as rebornLoad } from "#content/routes/comics/[region]/+page.server.js";
import type { PageServerData as RebornData } from "#content-types/comics/[region]/$types.js";
import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = (event) => callRebornLoad<RebornData>(rebornLoad, event);
