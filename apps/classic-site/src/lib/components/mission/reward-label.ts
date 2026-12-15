// The name a reward item shows in its icon's tooltip: the item's own name when the server
// has one (a title, a gacha ticket), else the resource type's name.
import type { MissionResourceBoxDetail } from "#content/lib/domain/mission.js";
import type { I18nTranslator as ContentSiteTranslator } from "@platform/i18n-runtime";

const namedResourceTypes = new Set([
  "coin",
  "jewel",
  "gacha_ticket",
  "material",
  "honor",
  "bonds_honor",
  "virtual_coin"
]);

/** `prefix` is the page's namespace: `mission`, `honor` or `virtualLive` (each has the names). */
export const createRewardLabel =
  (t: ContentSiteTranslator, prefix: "mission" | "honor" | "virtualLive" = "mission") =>
  (detail: Pick<MissionResourceBoxDetail, "resourceType"> & { resourceName?: string | null }) =>
    detail.resourceName ??
    (detail.resourceType && namedResourceTypes.has(detail.resourceType)
      ? t(`${prefix}.resource.${detail.resourceType}`)
      : t(`${prefix}.reward`));
