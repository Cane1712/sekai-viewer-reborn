// Label keys of MySekai values (packages/i18n-source/sekai-viewer-neo/mysekai.json) and the
// JP-bucket URLs its pictures and sounds come from.
import type { MysekaiMaterialTab } from "@platform/sekai-domain";
import { assets } from "#lib/data/assets.js";

/** A MySekai asset: every region's bundle names match JP's, and only the JP bucket has them. */
export const mysekaiAsset = (path: string | null): string | null =>
  path ? assets.url("jp", path) : null;

export const materialTabLabels: Readonly<
  Record<MysekaiMaterialTab, { readonly labelKey: string }>
> = {
  wood: { labelKey: "mysekai.material.wood" },
  mineral: { labelKey: "mysekai.material.mineral" },
  plant: { labelKey: "mysekai.material.plant" },
  other: { labelKey: "mysekai.material.other" }
};

export const layoutLabels: Readonly<Record<string, { readonly labelKey: string }>> = {
  floor: { labelKey: "mysekai.layout.floor" },
  floor_appearance: { labelKey: "mysekai.layout.floor_appearance" },
  road: { labelKey: "mysekai.layout.road" },
  rug: { labelKey: "mysekai.layout.rug" },
  wall: { labelKey: "mysekai.layout.wall" },
  wall_appearance: { labelKey: "mysekai.layout.wall_appearance" }
};

export const siteLabels: Readonly<Record<string, { readonly labelKey: string }>> = {
  any: { labelKey: "mysekai.site.any" },
  home: { labelKey: "mysekai.site.home" },
  room: { labelKey: "mysekai.site.room" }
};

export const shopTypeLabels: Readonly<Record<"material" | "tool", { readonly labelKey: string }>> =
  {
    material: { labelKey: "mysekai.shop.material" },
    tool: { labelKey: "mysekai.shop.tool" }
  };

/** What a shop item costs, by resource type; the game sells for crystals (`jewel`) only. */
export const costLabels: Readonly<Record<string, { readonly labelKey: string }>> = {
  jewel: { labelKey: "mysekai.shop.jewel" }
};

/** `★★★` for a rarity of 3. */
export const stars = (rarity: number | null): string =>
  rarity === null ? "" : "★".repeat(Math.max(0, Math.min(rarity, 6)));
