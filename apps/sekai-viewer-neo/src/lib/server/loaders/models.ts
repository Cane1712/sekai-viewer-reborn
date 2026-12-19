import { num, obj, objs, str, type MasterApi, type Region } from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";
import { assetCharacterId } from "#lib/views/model/model-list.js";
import { skipEdgeCache } from "../page-cache.js";

/** What the model viewer shows: a card's character, or a character directly. */
export type ModelSubject =
  | {
      readonly kind: "card";
      readonly id: number;
      readonly characterId: number;
      readonly title: string;
      readonly supportUnit: string | null;
    }
  | { readonly kind: "character"; readonly id: number; readonly characterId: number };

/** A chibi (Spine) model of the character, with the Live2D costume it goes with, if any. */
export type ChibiModel = { readonly name: string; readonly live2d: string | null };

const KEY = /^(card|character)-(\d{1,9})$/;

/** Every costume2d of the region (a few pages). */
const fetchCostume2ds = async (api: MasterApi, region: Region) => {
  const first = await api.get(`costume2ds/${region}/list`, { page: 1, page_size: 100 });
  const pages = Math.min(20, num(obj(first.pagination)?.total_pages) ?? 1);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
      api.get(`costume2ds/${region}/list`, { page: index + 2, page_size: 100 })
    )
  );
  return [first, ...rest].flatMap((page) => objs(page.items));
};

/** The subject of `/model/<key>` and the chibi models of its character. */
export const loadModel = async (api: MasterApi, region: Region, key: string) => {
  const match = KEY.exec(key);
  if (match === null) error(404, "Not found");
  const id = Number(match[2]);

  let subject: ModelSubject;
  if (match[1] === "card") {
    const card = await api.get(`cards/${region}/${id}`);
    const characterId = num(card.characterId) ?? num(obj(card.character)?.id);
    if (characterId === null) error(404, "Not found");
    const supportUnit = str(card.supportUnit);
    subject = {
      kind: "card",
      id,
      characterId,
      title: str(card.prefix) ?? "",
      supportUnit: supportUnit === "none" ? null : supportUnit
    };
  } else {
    if (id > 26) error(404, "Not found");
    subject = { kind: "character", id, characterId: id };
  }

  // Chibi models are JP assets; the costume list is the same on every server.
  let chibis: ChibiModel[] = [];
  try {
    const seen = new Set<string>();
    for (const costume of await fetchCostume2ds(api, "jp")) {
      const name = str(costume.spineAssetbundleName);
      if (name === null || seen.has(name) || assetCharacterId(name) !== subject.characterId)
        continue;
      seen.add(name);
      chibis.push({ name, live2d: str(costume.live2dAssetbundleName) });
    }
  } catch {
    // Without master data the viewer still shows the Live2D models.
    skipEdgeCache();
    chibis = [];
  }

  return { region, key, subject, chibis };
};

export type ModelData = Awaited<ReturnType<typeof loadModel>>;
