<script lang="ts">
  // A MySekai material: what it is, where it is gathered, whose it is, and the fixtures it
  // builds (with how many each takes).
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import {
    mysekaiFixturePath,
    mysekaiMaterialPath,
    mysekaiMaterialTab
  } from "@platform/sekai-domain";
  import Section from "#lib/components/content/Section.svelte";
  import { FIXTURE_GRID } from "#lib/components/content/thumb-grid.js";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import type { loadMysekaiMaterial } from "#lib/server/loaders/mysekai.js";
  import LayerLink from "../LayerLink.svelte";
  import Thumb from "../library/Thumb.svelte";
  import { useView } from "../view-context.js";
  import { materialTabLabels, mysekaiAsset, stars } from "./mysekai-labels.js";

  let { data }: { data: Awaited<ReturnType<typeof loadMysekaiMaterial>> } = $props();
  const text = useText();
  const view = useView();

  const material = $derived(data.material);
  const region = $derived(data.region);
  // Common materials go into hundreds of fixtures; the rest wait for a tap.
  const USED_BY_FIRST = 48;
  let showAllOf = $state<number | null>(null);
  const usedBy = $derived(
    showAllOf === material.id ? material.usedBy : material.usedBy.slice(0, USED_BY_FIRST)
  );
</script>

<svelte:head>
  {#if view.mode === "page"}<title>{text().f("page.title", { page: material.name })}</title>{/if}
</svelte:head>

<article class="flex flex-col gap-5 p-4 lg:p-5">
  <header class="flex items-start gap-4" data-reveal>
    <Thumb
      src={mysekaiAsset(mysekaiMaterialPath(material.iconBundle))}
      alt=""
      fit="contain"
      class="lanes size-24 border border-line bg-surf"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="bg-brand px-1.5 py-0.5 text-xs font-bold text-brand-fg"
          >{text().t(materialTabLabels[mysekaiMaterialTab(material.materialType)].labelKey)}</span
        >
        {#if material.rarity !== null}
          <span class="font-mono text-xs text-muted"
            ><span aria-hidden="true">{stars(material.rarity)}</span><span class="sr-only"
              >{text().f("mysekai.rarity", {
                rarity: formatNumber(material.rarity, text().locale)
              })}</span
            ></span
          >
        {/if}
      </div>
      <h2 class="text-xl/tight font-black">{material.name}</h2>
      {#if material.description}
        <p class="text-sm whitespace-pre-line text-muted">{material.description}</p>
      {/if}
    </div>
  </header>

  {#if material.sites.length > 0}
    <Section title={text().t("mysekai.material.sites")}>
      <ul class="flex flex-wrap gap-1.5">
        {#each material.sites as site (site.id)}
          <li class="border border-line bg-surf px-2.5 py-1.5 text-sm font-bold">{site.name}</li>
        {/each}
      </ul>
    </Section>
  {/if}

  {#if material.characterIds.length > 0}
    <Section title={text().t("mysekai.material.characters")}>
      <ul class="flex flex-wrap gap-3">
        {#each material.characterIds as id (id)}
          <li>
            <a
              href={`/characters?c=${id}`}
              class="flex items-center text-sm font-bold hover:text-hi"
            >
              <CharacterTag {id} size={36} class="gap-x-2" />
            </a>
          </li>
        {/each}
      </ul>
    </Section>
  {/if}

  <Section
    title={text().t("mysekai.material.usedBy")}
    meta={material.usedBy.length > 0
      ? formatNumber(material.usedBy.length, text().locale)
      : undefined}
  >
    {#if material.usedBy.length === 0}
      <p class="text-sm text-muted">{text().t("mysekai.material.unused")}</p>
    {:else}
      <ul class={[FIXTURE_GRID, "gap-3"]}>
        {#each usedBy as use (use.fixture.id)}
          <li>
            <LayerLink
              href={`/mysekai/fixture/${region}/${use.fixture.id}`}
              class="group flex flex-col gap-1 hover:text-hi"
            >
              <span class="relative block">
                <Thumb
                  src={mysekaiAsset(mysekaiFixturePath(use.fixture))}
                  alt=""
                  fit="contain"
                  class="aspect-square w-full border border-line bg-surf group-hover:border-hi"
                />
                <span
                  class="absolute right-0 bottom-0 bg-fg/80 px-1 font-mono text-[11px] font-bold text-bg"
                  >×{formatNumber(use.quantity, text().locale)}</span
                >
              </span>
              <span class="line-clamp-2 text-xs font-bold">{use.fixture.name}</span>
            </LayerLink>
          </li>
        {/each}
      </ul>
      {#if usedBy.length < material.usedBy.length}
        <button
          type="button"
          class="chamfer press min-h-11 self-center bg-surf px-5 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
          use:hit
          onclick={() => (showAllOf = material.id)}
          >{text().f("mysekai.material.showAll", { count: material.usedBy.length })}</button
        >
      {/if}
    {/if}
  </Section>
</article>
