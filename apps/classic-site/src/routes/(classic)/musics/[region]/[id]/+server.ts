// The old `/musics/<region>/<id>` address, under the classic base path.
import { redirect } from "@sveltejs/kit";
import { resolve } from "$app/paths";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = ({ params, url }) => {
  redirect(
    301,
    `${resolve("/(classic)/music/[region]/[id]", { region: params.region, id: params.id })}${url.search}`
  );
};
