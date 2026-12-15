// The old `/musics/<region>/<id>/download/progress` address, under the classic base.
import { redirect } from "@sveltejs/kit";
import { resolve } from "$app/paths";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = ({ params, url }) => {
  redirect(
    301,
    `${resolve("/(classic)/music/[region]/[id]/download/progress", { region: params.region, id: params.id })}${url.search}`
  );
};
