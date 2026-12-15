<script lang="ts">
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";

  type Props = {
    seq: number | string;
    sentence: string;
    /** `character_mission:<type>`, filled with `values` (`name`, `count`). */
    contentKey?: string;
    values?: Record<string, string | number>;
    /** The target's EXP and reward. */
    details?: readonly string[];
    anchorKey: string;
  };

  let { seq, sentence, contentKey, values, details = [], anchorKey }: Props = $props();
</script>

<article class="cv-card" data-list-anchor={anchorKey}>
  <div class="cv-card-content grid grid-cols-12 items-center gap-2" style:padding-bottom="16px">
    <div class="col-span-2 flex justify-center">
      <span class="cv-chip"><span class="cv-chip__label">{seq}</span></span>
    </div>
    <div class="col-span-10">
      <ContentTrans
        original={sentence}
        {contentKey}
        {values}
        variant="subtitle1"
        as="p"
        class="m-0"
      />
      {#if details.length > 0}
        <p class="cv-body2 cv-text-secondary m-0 tabular-nums">{details.join(" · ")}</p>
      {/if}
    </div>
  </div>
</article>
