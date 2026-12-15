import {
  GET as rebornGET,
  POST as rebornPOST
} from "#content/routes/music/[region]/[id]/download/progress/+server.js";
import { rebornHandler } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = rebornHandler(rebornGET);
export const POST: RequestHandler = rebornHandler(rebornPOST);
