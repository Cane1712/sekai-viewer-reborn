import { json } from "@sveltejs/kit";
import {
  eventPointModes,
  pickDifficulties,
  type EventPointMode,
  type PickDifficulty
} from "@platform/sekai-domain";
import { masterApi, optional, routeId, routeRegion } from "#lib/server/api.js";
import { loadBoosts, loadPickRows } from "#lib/server/loaders/event-pick.js";
import type { RequestHandler } from "./$types";

const number = (value: string | null, min: number, max: number): number | null => {
  if (value === null || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
};

/**
 * Event points of one live of every song for a team (Event › Song pick). The team comes in the
 * query: total power, bonus %, the six skill slots (%), the live bonus multiplier, mode and
 * difficulty.
 */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  routeId(params.id);
  const api = masterApi(fetch);
  const query = url.searchParams;
  const mode = query.get("mode") as EventPointMode;
  const difficulty = query.get("difficulty") as PickDifficulty;
  const power = number(query.get("power"), 1, 10_000_000);
  const bonus = number(query.get("bonus"), 0, 10_000);
  const boost = number(query.get("boost"), 1, 100);
  const skills = (query.get("skills") ?? "").split(",").map((value) => number(value, 0, 1000));
  if (
    !eventPointModes.includes(mode) ||
    !pickDifficulties.includes(difficulty) ||
    power === null ||
    bonus === null ||
    boost === null ||
    skills.length !== 6 ||
    skills.some((value) => value === null)
  ) {
    return json({ status: "invalid" }, { status: 400 });
  }
  const [result, boosts] = await Promise.all([
    loadPickRows(api, fetch, region, {
      mode,
      difficulty,
      power: Math.round(power),
      bonus,
      boost: Math.round(boost),
      skills: skills as number[]
    }),
    optional(() => loadBoosts(api, region))
  ]);
  setHeaders({ "cache-control": "public, max-age=300" });
  return json({ ...result, boosts: boosts ?? [] });
};
