<script lang="ts">
  import ListCount from "#lib/components/content/ListCount.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  // Library › Materials: every MySekai material as an icon grid, by the game's tabs.
  import { mysekaiMaterialPath, mysekaiMaterialTabs } from "@platform/sekai-domain";
  import Chip from "#lib/components/content/Chip.svelte";
  import { ICON_GRID } from "#lib/components/content/thumb-grid.js";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import LayerLink from "../LayerLink.svelte";
  import Thumb from "../library/Thumb.svelte";
  import { extraHref, parseExtraQuery, type MaterialQuery } from "../extra/extra-query.js";
  import { materialTabLabels, mysekaiAsset, stars } from "./mysekai-labels.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "materials" }> } = $props();
  const text = useText();

  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending?.searchParams.get("cat") === "materials"
      ? (parseExtraQuery("materials", pending.searchParams) as MaterialQuery)
      : data.query
  );
  const go = (change: Partial<MaterialQuery>): void =>
    navigate(extraHref({ ...query, ...change }), { replace: true, reset: false });
</script>

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-1.5">
    <div class="flex flex-wrap gap-1.5" role="group" aria-label={text().t("mysekai.material.type")}>
      <Chip pressed={query.tab === null} onclick={() => go({ tab: null })}
        >{text().t("mysekai.all")}</Chip
      >
      {#each mysekaiMaterialTabs as tab (tab)}
        <Chip
          pressed={query.tab === tab}
          onclick={() => go({ tab: query.tab === tab ? null : tab })}
          >{text().t(materialTabLabels[tab].labelKey)}</Chip
        >
      {/each}
    </div>
    <ListCount>{text().f("mysekai.count", { count: data.page.total })}</ListCount>
  </div>

  <div data-results>
    {#if data.page.items.length === 0}
      <Empty>
        {text().t("content.empty")}
      </Empty>
    {:else}
      <ul class={[ICON_GRID, "gap-3"]}>
        {#each data.page.items as material (material.id)}
          <li>
            <LayerLink
              href={`/mysekai/material/${data.region}/${material.id}`}
              class="group flex flex-col gap-1 hover:text-hi"
            >
              <Thumb
                src={mysekaiAsset(mysekaiMaterialPath(material.iconBundle))}
                alt=""
                fit="contain"
                class="aspect-square w-full border border-line bg-surf group-hover:border-hi"
              />
              <span class="line-clamp-2 text-xs font-bold">{material.name}</span>
              {#if material.rarity !== null}
                <span class="font-mono text-[11px] text-muted"
                  ><span aria-hidden="true">{stars(material.rarity)}</span><span class="sr-only"
                    >{text().f("mysekai.rarity", {
                      rarity: formatNumber(material.rarity, text().locale)
                    })}</span
                  ></span
                >
              {/if}
            </LayerLink>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>
