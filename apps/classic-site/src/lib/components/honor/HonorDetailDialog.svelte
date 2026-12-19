<!-- `levelDetails` adds a level's own rarity and degree, as the title list shows. -->
<script lang="ts" module>
  export type HonorDialogLabels = {
    id: string;
    title: string;
    group: string;
    rarity: string;
    level: string;
    description: string;
    rewards: string;
    imageUnavailable: string;
    rarityOf: (rarity: string) => string;
  };
</script>

<script lang="ts">
  import type { HonorDegreeAssetResolver } from "@platform/ui-shell";
  import { Dialog } from "@platform/ui-classic";
  import type { Snippet } from "svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import type { Honor, HonorGroupMetadata } from "#content/lib/domain/honor.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { toCatalogueHonorDegree } from "#content/lib/honor-degree.js";
  import HonorArtwork from "./HonorArtwork.svelte";

  type Props = {
    open: boolean;
    honor: Honor | null;
    region: SupportedRegion;
    resolveAsset: HonorDegreeAssetResolver;
    labels: HonorDialogLabels;
    levelDetails?: boolean;
    /** Rows after Title (a title mission's own rows). */
    extraRows?: Snippet;
  };

  let {
    open = $bindable(false),
    honor,
    region,
    resolveAsset,
    labels,
    levelDetails = false,
    extraRows
  }: Props = $props();

  const emptyGroup: HonorGroupMetadata = {
    id: null,
    name: null,
    honorType: null,
    backgroundAssetBundleName: null,
    frameName: null
  };
  const group = $derived(honor?.group ?? emptyGroup);
  const name = $derived(honor?.name ?? "");
</script>

<Dialog bind:open ariaLabel={name || labels.title} maxWidth="sm" fullWidth>
  {#if honor}
    <div class="mb-2 flex justify-center">
      <HonorArtwork
        degree={toCatalogueHonorDegree(honor, group)}
        {region}
        {resolveAsset}
        label={name}
        imageUnavailableLabel={labels.imageUnavailable}
      />
    </div>
    <GridOut>
      <DetailRow label={labels.id} value={honor.id} />
      <DetailRow label={labels.title}>
        <ContentTrans
          original={name}
          contentKey={name ? `honor_name:${name}` : undefined}
          align="right"
        />
      </DetailRow>
      {#if extraRows}{@render extraRows()}{/if}
      <DetailRow label={labels.group}>
        <ContentTrans
          original={group.name ?? ""}
          contentKey={group.id === null ? undefined : `honorGroup_name:${group.id}`}
          align="right"
        />
      </DetailRow>
      {#if honor.honorRarity}
        <DetailRow label={labels.rarity} value={labels.rarityOf(honor.honorRarity)} />
      {/if}
      {#each honor.levels as level, index (`${level.level ?? "level"}-${index}`)}
        <DetailRow label={labels.level} value={level.level} />
        <DetailRow label={labels.description}>
          <span class="block text-right">{level.description ?? ""}</span>
        </DetailRow>
        {#if levelDetails && level.honorRarity}
          <DetailRow label={labels.rarity} value={labels.rarityOf(level.honorRarity)} />
        {/if}
        {#if levelDetails && level.assetBundleName}
          <DetailRow label={labels.rewards}>
            <span class="block w-1/2 min-w-40">
              <HonorArtwork
                degree={toCatalogueHonorDegree(honor, group, level.level)}
                {region}
                {resolveAsset}
                label={name}
                imageUnavailableLabel={labels.imageUnavailable}
              />
            </span>
          </DetailRow>
        {/if}
      {/each}
    </GridOut>
  {/if}
</Dialog>
