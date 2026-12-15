// The way out of a MySekai record a region lacks (Reborn links the JP page).
import { error } from "@sveltejs/kit";

/**
 * For a fixture or material this region lacks: `["jp"]` when JP has it (other regions follow
 * JP), `[]` when JP lacks it too. An id no region has is not a page, so this throws a 404 then.
 * When JP cannot be asked, the page stays, without a link, rather than answering a false 404.
 */
export const findMysekaiElsewhere = async (
  status: "ready" | "notFound" | "error",
  region: string,
  fetchJp: () => Promise<unknown>
): Promise<string[]> => {
  if (status !== "notFound") return [];
  if (region === "jp") error(404, "Not found");
  const item = await fetchJp().catch(() => undefined);
  if (item === null) error(404, "Not found");
  return item === undefined ? [] : ["jp"];
};
