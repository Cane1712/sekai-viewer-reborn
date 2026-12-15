import { GET as rebornGET } from "#reborn-routes/api/gacha/[region]/[id]/probabilities/+server.js";
import { rebornHandler } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = rebornHandler(rebornGET);
