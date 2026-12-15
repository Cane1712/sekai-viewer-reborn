import { rebornHandler } from "@platform/ui-classic/server/reborn-load";
import { GET as rebornGET } from "#tools/routes/tracker/[region]/cards/+server.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = rebornHandler(rebornGET);
