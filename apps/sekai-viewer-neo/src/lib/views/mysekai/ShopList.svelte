<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  import ListCount from "#lib/components/content/ListCount.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  // Library › Secret shop: what MySekai's secret shop sells (materials and tools), its price
  // and how many a World Pass allows. Only JP has the shop so far.
  import { mysekaiResourcePath } from "@platform/sekai-domain";
  import Chip from "#lib/components/content/Chip.svelte";
  import { assets } from "#lib/data/assets.js";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import LayerLink from "../LayerLink.svelte";
  import Thumb from "../library/Thumb.svelte";
  import { extraHref, parseExtraQuery, type ShopQuery } from "../extra/extra-query.js";
  import { costLabels, mysekaiAsset, shopTypeLabels, stars } from "./mysekai-labels.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "shop" }> } = $props();
  const text = useText();

  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending?.searchParams.get("cat") === "shop"
      ? (parseExtraQuery("shop", pending.searchParams) as ShopQuery)
      : data.query
  );
  const go = (change: Partial<ShopQuery>): void =>
    navigate(extraHref({ ...query, ...change }), { replace: true, reset: false });

  const types = ["material", "tool"] as const;
  const costName = (type: string): string =>
    costLabels[type] ? text().t(costLabels[type].labelKey) : type;
  // Nothing at all (not merely filtered out): the server has no shop.
  const noShop = $derived(data.page.items.length === 0 && query.type === null && query.q === "");
</script>

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-1.5">
    {#if !noShop}
      <div class="flex flex-wrap gap-1.5" role="group" aria-label={text().t("mysekai.shop.type")}>
        <Chip pressed={query.type === null} onclick={() => go({ type: null })}
          >{text().t("mysekai.all")}</Chip
        >
        {#each types as type (type)}
          <Chip
            pressed={query.type === type}
            onclick={() => go({ type: query.type === type ? null : type })}
            >{text().t(shopTypeLabels[type].labelKey)}</Chip
          >
        {/each}
      </div>
    {/if}
    <ListCount>{text().f("mysekai.count", { count: data.page.total })}</ListCount>
  </div>

  <div data-results>
    {#if noShop}
      <Empty>
        {text().t("mysekai.shop.none")}
      </Empty>
    {:else if data.page.items.length === 0}
      <Empty>
        {text().t("content.empty")}
      </Empty>
    {:else}
      <RowList cols="grid-cols-1 lg:grid-cols-2">
        {#each data.page.items as item (item.id)}
          <li class={rowClass("xl")}>
            {#each item.resources.slice(0, 1) as resource (resource.resourceId)}
              <Thumb
                src={mysekaiAsset(mysekaiResourcePath(resource))}
                alt=""
                fit="contain"
                class="size-12 bg-transparent"
              />
            {/each}
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              {#each item.resources as resource (resource.resourceId)}
                {@const name = resource.name ?? "—"}
                <span class="flex min-w-0 items-baseline gap-1.5">
                  {#if resource.resourceType === "mysekai_material" && resource.resourceId !== null}
                    <LayerLink
                      href={`/mysekai/material/${data.region}/${resource.resourceId}`}
                      class="truncate font-bold hover:text-hi">{name}</LayerLink
                    >
                  {:else}
                    <span class="truncate font-bold">{name}</span>
                  {/if}
                  <span class="shrink-0 font-mono text-xs"
                    >×{formatNumber(resource.quantity, text().locale)}</span
                  >
                  {#if resource.rarity !== null}
                    <span class="shrink-0 font-mono text-[11px] text-muted" aria-hidden="true"
                      >{stars(resource.rarity)}</span
                    >
                  {/if}
                </span>
              {/each}
              <span class="truncate text-xs text-muted"
                >{item.limit === "none"
                  ? text().t("mysekai.shop.noLimit")
                  : item.limit
                    ? text().f("mysekai.shop.perPass", { count: item.limit.perPass })
                    : ""}</span
              >
            </span>
            <span class="flex shrink-0 flex-col items-end gap-0.5">
              {#each item.costs as cost (cost.resourceType)}
                <span class="inline-flex items-center gap-1 font-mono text-sm font-bold">
                  {#if cost.resourceType === "jewel"}
                    <img
                      src={assets.commonMaterial("jewel")}
                      alt={costName(cost.resourceType)}
                      class="size-5 object-contain"
                      loading="lazy"
                    />
                  {:else}
                    <span class="text-xs text-muted">{costName(cost.resourceType)}</span>
                  {/if}
                  {formatNumber(cost.quantity, text().locale)}
                </span>
              {/each}
            </span>
          </li>
        {/each}
      </RowList>
    {/if}
  </div>
</div>
