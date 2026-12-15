import { GET as rebornGET } from "#reborn-routes/mysekai/soundtracks/[region]/[id]/download/+server.js";
import { rebornHandler } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = rebornHandler(rebornGET);
