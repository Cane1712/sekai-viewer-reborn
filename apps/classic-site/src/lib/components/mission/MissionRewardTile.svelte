<script lang="ts">
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import ResourceBox from "#classic/components/classic/ResourceBox.svelte";
  import type { MissionResourceBoxDetail } from "#content/lib/domain/mission.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";

  type Props = {
    sentence: string;
    /** The content key for the sentence (`normal_mission:<id>`, `beginner_mission:<id>`). */
    contentKey?: string;
    rewards: readonly MissionResourceBoxDetail[];
    region: SupportedRegion;
    rewardLabel: (
      detail: Pick<MissionResourceBoxDetail, "resourceType"> & { resourceName?: string | null }
    ) => string;
    anchorKey: string;
  };

  let { sentence, contentKey, rewards, region, rewardLabel, anchorKey }: Props = $props();
</script>

<article class="cv-card grid grid-cols-12 items-center" data-list-anchor={anchorKey}>
  <div class="cv-card-content col-span-8 md:col-span-9" style:padding-bottom="16px">
    <ContentTrans original={sentence} {contentKey} variant="subtitle1" as="p" class="m-0" />
  </div>
  <div class="col-span-4 flex justify-end pr-2 md:col-span-3">
    <ResourceBox details={rewards} {region} labelOf={rewardLabel} justifyContent="flex-end" />
  </div>
</article>
