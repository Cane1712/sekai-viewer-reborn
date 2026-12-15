<!-- Titles > Others, and Titles > Kizuna with `?honor_type=bonds`. -->
<script lang="ts">
  import "#classic/icons/routes/honors.js";
  import BondsHonorListView from "#classic/components/honor/BondsHonorListView.svelte";
  import HonorListView from "#classic/components/honor/HonorListView.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { rememberListQuery } from "#classic/list-query-memory.svelte.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));
  // Both lists show one tile per title, so both count titles.
  const countLabel = (count: number): string => tf("honor.titleCount", { count });

  // Each list remembers its own sort and filters: Others its honor type, Kizuna its two
  // character filters.
  const isBonds = (url: { search: string }): boolean =>
    new URLSearchParams(url.search).get("honor_type") === "bonds";
  rememberListQuery({
    key: (url) =>
      isBonds(url) ? "content_site_bonds_honor_list_query" : "content_site_honor_list_query",
    params: (url) =>
      isBonds(url)
        ? ["chara1", "chara2", "sort_by", "sort_order"]
        : ["honor_type", "sort_by", "sort_order"],
    context: (url) => (isBonds(url) ? ["honor_type"] : [])
  });
</script>

{#if data.kind === "bonds"}
  <BondsHonorListView
    region={data.region}
    query={data.bondsQuery}
    catalogue={data.bondsCatalogue}
    characters={data.characters}
    viewData={data.bondsView}
    {t}
    {labels}
    {countLabel}
  />
{:else}
  <HonorListView
    region={data.region}
    query={data.query}
    catalogue={data.catalogue}
    honorTypes={data.honorTypes}
    {t}
    {labels}
    {countLabel}
  />
{/if}
