import { isCharacterId } from "@platform/sekai-domain";
import { loadCharacterPage, parseCharacterTab } from "#lib/server/loaders/characters.js";
import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

/** Hatsune Miku: the character shown before the visitor picks one or an oshi. */
const DEFAULT_CHARACTER = 21;

export const load: PageServerLoad = ({ url, fetch }) => {
  const id = Number(url.searchParams.get("c"));
  return withApi(() =>
    loadCharacterPage(masterApi(fetch), pageRegion(url), {
      id: isCharacterId(id) ? id : DEFAULT_CHARACTER,
      tab: parseCharacterTab(url.searchParams.get("tab")),
      rarity: url.searchParams.get("rarity")
    })
  );
};
