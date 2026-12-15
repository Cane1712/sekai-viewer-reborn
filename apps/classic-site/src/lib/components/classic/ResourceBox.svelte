<!-- The items of one reward box. The server puts the costume thumbnail and the word image bundle
     in `resourceAssetbundleName`. -->
<script lang="ts">
  import RewardItem from "#content/lib/components/shared/RewardItem.svelte";
  import type { MissionResourceBoxDetail } from "#content/lib/domain/mission.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { getRemoteAssetEndpointURL } from "#content/lib/assets/index.js";
  import { isTitleReward } from "#content/lib/domain/reward-item.js";
  import CommonMaterialIcon from "./CommonMaterialIcon.svelte";
  import DegreeImage from "./DegreeImage.svelte";

  type Detail = Pick<
    MissionResourceBoxDetail,
    "resourceType" | "resourceId" | "resourceAssetbundleName" | "resourceQuantity"
  > &
    Partial<Pick<MissionResourceBoxDetail, "resourceLevel" | "resourceRarity" | "resourceName">>;

  type Props = {
    details: readonly Detail[];
    region: SupportedRegion;
    /** The item's name for icons and tooltips. */
    labelOf: (detail: Detail) => string;
    justifyContent?: "space-around" | "flex-start" | "center" | "flex-end" | "space-between";
    materialJustifyContent?: "center" | "flex-start" | "flex-end";
  };

  let {
    details,
    region,
    labelOf,
    justifyContent = "space-around",
    materialJustifyContent = "center"
  }: Props = $props();

  /**
   * The image of the item types drawn outside CommonMaterialIcon, or null. Costume
   * thumbnails and word images may be missing on a region's server; the JP one stands in.
   */
  const pictureOf = (
    detail: Detail
  ): { endpoint: string; width: number | null; height: number | null } | null => {
    const bundle = detail.resourceAssetbundleName;
    if (detail.resourceType === "costume_3d" && bundle) {
      return { endpoint: `thumbnail/costume/${bundle}.webp`, width: 64, height: 64 };
    }
    if (detail.resourceType === "bonds_honor_word" && bundle) {
      return { endpoint: `bonds_honor/word/${bundle}_01.webp`, width: 160, height: null };
    }
    if (detail.resourceType === "ad_reward_random_box" && detail.resourceId) {
      const id = String(detail.resourceId).padStart(4, "0");
      return { endpoint: `thumbnail/ad_reward/ad_reward${id}.webp`, width: 64, height: 64 };
    }
    return null;
  };

  const fallBackToJp = (event: Event, endpoint: string): void => {
    const image = event.currentTarget as HTMLImageElement;
    const jp = getRemoteAssetEndpointURL(endpoint, "jp");
    if (region !== "jp" && image.src !== jp) image.src = jp;
    else image.style.visibility = "hidden";
  };
</script>

{#if details.length > 0}
  <ul
    class="m-0 flex list-none flex-wrap items-center gap-2 p-0"
    style:justify-content={justifyContent}
  >
    {#each details as detail, index (`${detail.resourceType}-${detail.resourceId}-${index}`)}
      {@const picture = pictureOf(detail)}
      <li>
        {#if picture}
          <span
            class="inline-flex flex-col items-center gap-2"
            style:align-items={materialJustifyContent}
            title={labelOf(detail)}
          >
            <img
              src={getRemoteAssetEndpointURL(picture.endpoint, region)}
              alt={labelOf(detail)}
              width={picture.width}
              height={picture.height}
              class="block object-contain"
              style:width={picture.width ? `${picture.width}px` : null}
              style:height={picture.height ? `${picture.height}px` : "auto"}
              loading="lazy"
              decoding="async"
              onerror={(event) => fallBackToJp(event, picture.endpoint)}
            />
            {#if detail.resourceType === "ad_reward_random_box" && detail.resourceQuantity !== null}
              <span class="cv-body2">{detail.resourceQuantity}</span>
            {/if}
          </span>
        {:else if isTitleReward(detail.resourceType)}
          <DegreeImage {detail} {region} label={labelOf(detail)} />
        {:else if detail.resourceType === "stamp"}
          <RewardItem {detail} {region} label={labelOf(detail)} quantityLabel={null} size="lg" />
        {:else}
          <CommonMaterialIcon
            materialName={detail.resourceType ?? ""}
            materialId={detail.resourceId}
            assetbundleName={detail.resourceAssetbundleName}
            rarity={detail.resourceRarity ?? null}
            quantity={detail.resourceQuantity}
            {region}
            label={labelOf(detail)}
            justify={materialJustifyContent}
          />
        {/if}
      </li>
    {/each}
  </ul>
{/if}
