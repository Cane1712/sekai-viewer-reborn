// The name a virtual live reward shows in its icon's tooltip: the item's own name when the server
// has one (a title, a gacha ticket), else the resource type's name.
import type { I18nTranslator } from "@platform/i18n-runtime";

const namedResourceTypes = new Set([
  "coin",
  "jewel",
  "gacha_ticket",
  "material",
  "honor",
  "bonds_honor",
  "virtual_coin"
]);

export const createVirtualLiveRewardLabel =
  (t: I18nTranslator) =>
  (detail: { resourceType: string | null; resourceName?: string | null }): string =>
    detail.resourceName ??
    (detail.resourceType && namedResourceTypes.has(detail.resourceType)
      ? t(`virtualLive.resource.${detail.resourceType}`)
      : t("virtualLive.reward"));
