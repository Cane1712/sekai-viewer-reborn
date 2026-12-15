import { rebornHandler } from "@platform/ui-classic/server/reborn-load";
import { GET as rebornGET } from "#reborn-routes/tracker/[region]/cards/+server.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = rebornHandler(rebornGET);
