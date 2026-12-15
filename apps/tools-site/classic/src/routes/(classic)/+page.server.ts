import { callRebornLoad } from "@platform/ui-classic/server/reborn-load";
import { load as rebornLoad } from "#reborn-routes/+page.server.js";
import type { PageServerLoad } from "./$types";

type RebornData = Awaited<ReturnType<typeof rebornLoad>>;

export const load: PageServerLoad = (event) => callRebornLoad<RebornData>(rebornLoad, event);
