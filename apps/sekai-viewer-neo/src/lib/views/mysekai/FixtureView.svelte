<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  // A MySekai fixture (furniture): its picture, genre and tags, size and placement, the
  // materials its blueprint takes, how the blueprint is obtained, what it breaks down into,
  // the characters it gives a bonus and its colors.
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import {
    mysekaiFixturePath,
    mysekaiMaterialPath,
    type MysekaiMaterialCost
  } from "@platform/sekai-domain";
  import Section from "#lib/components/content/Section.svelte";
  import StatTile from "#lib/components/content/StatTile.svelte";
  import { ICON_GRID } from "#lib/components/content/thumb-grid.js";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { loadMysekaiFixture } from "#lib/server/loaders/mysekai.js";
  import LayerLink from "../LayerLink.svelte";
  import Thumb from "../library/Thumb.svelte";
  import { useView } from "../view-context.js";
  import { layoutLabels, mysekaiAsset, siteLabels } from "./mysekai-labels.js";

  let { data }: { data: Awaited<ReturnType<typeof loadMysekaiFixture>> } = $props();
  const text = useText();
  const view = useView();

  const fixture = $derived(data.fixture);
  const region = $derived(data.region);
  const number = (value: number): string => formatNumber(value, text().locale);

  const genre = $derived(
    [fixture.mainGenre?.name, fixture.subGenre?.name]
      .filter((name, index, all): name is string => Boolean(name) && all.indexOf(name) === index)
      .join(" / ")
  );
  const facts = $derived(
    [
      fixture.gridSize && {
        label: text().t("mysekai.fixture.size"),
        value: text().f("mysekai.fixture.sizeValue", {
          width: number(fixture.gridSize.width),
          depth: number(fixture.gridSize.depth),
          height: number(fixture.gridSize.height)
        })
      },
      fixture.layoutType &&
        layoutLabels[fixture.layoutType] && {
          label: text().t("mysekai.fixture.layout"),
          value: text().t(layoutLabels[fixture.layoutType].labelKey)
        },
      fixture.siteType &&
        siteLabels[fixture.siteType] && {
          label: text().t("mysekai.fixture.site"),
          value: text().t(siteLabels[fixture.siteType].labelKey)
        },
      fixture.blueprint?.craftLimit && {
        label: text().t("mysekai.fixture.craftLimit"),
        value: number(fixture.blueprint.craftLimit)
      }
    ].filter((fact): fact is { label: string; value: string } => Boolean(fact))
  );
  // Series, unit and character tags; a `none` tag only repeats the fixture's own name.
  const tags = $derived(fixture.tags.filter((tag) => tag.tagType !== "none"));
  const yesNo = (value: boolean): string => text().t(value ? "mysekai.yes" : "mysekai.no");
</script>

<svelte:head>
  {#if view.mode === "page"}<title>{text().f("page.title", { page: fixture.name })}</title>{/if}
</svelte:head>

{#snippet materials(costs: readonly MysekaiMaterialCost[])}
  <ul class={[ICON_GRID, "gap-3"]}>
    {#each costs as cost (cost.material.id)}
      <li>
        <LayerLink
          href={`/mysekai/material/${region}/${cost.material.id}`}
          class="group flex flex-col gap-1 hover:text-hi"
        >
          <span class="relative block">
            <Thumb
              src={mysekaiAsset(mysekaiMaterialPath(cost.material.iconBundle))}
              alt=""
              fit="contain"
              class="aspect-square w-full border border-line bg-surf group-hover:border-hi"
            />
            <span
              class="absolute right-0 bottom-0 bg-fg/80 px-1 font-mono text-[11px] font-bold text-bg"
              >×{number(cost.quantity)}</span
            >
          </span>
          <span class="line-clamp-2 text-xs font-bold">{cost.material.name}</span>
        </LayerLink>
      </li>
    {/each}
  </ul>
{/snippet}

<article class="flex flex-col gap-5 p-4 lg:p-5">
  <header class="flex flex-col gap-3 sm:flex-row sm:items-start" data-reveal>
    <Thumb
      src={mysekaiAsset(mysekaiFixturePath(fixture))}
      alt=""
      fit="contain"
      class="lanes aspect-square w-full max-w-48 border border-line bg-surf"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
      {#if genre}
        <span class="self-start bg-brand px-1.5 py-0.5 text-xs font-bold text-brand-fg"
          >{genre}</span
        >
      {/if}
      <h2 class="text-xl/tight font-black">{fixture.name}</h2>
      {#if fixture.flavorText && fixture.flavorText !== fixture.name}
        <p class="text-sm whitespace-pre-line text-muted">{fixture.flavorText}</p>
      {/if}
      {#if tags.length > 0}
        <ul class="flex flex-wrap gap-1.5" aria-label={text().t("mysekai.fixture.tags")}>
          {#each tags as tag (tag.id)}
            <li class="border border-line2 px-1.5 py-0.5 text-xs font-bold">{tag.name}</li>
          {/each}
        </ul>
      {/if}
    </div>
  </header>

  {#if facts.length > 0}
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {#each facts as fact (fact.label)}
        <StatTile label={fact.label} value={fact.value} mono={false} />
      {/each}
    </div>
  {/if}

  {#if fixture.blueprint}
    {#if fixture.blueprint.costs.length > 0}
      <Section title={text().t("mysekai.fixture.recipe")}>
        {@render materials(fixture.blueprint.costs)}
      </Section>
    {/if}
    <Section title={text().t("mysekai.fixture.obtain")}>
      <RowList as="dl" cols="grid-cols-1 sm:grid-cols-2">
        <div class="flex items-center justify-between gap-3 bg-surf px-3 py-2 text-sm">
          <dt class="text-muted">{text().t("mysekai.fixture.sketchable")}</dt>
          <dd class="font-bold">{yesNo(fixture.blueprint.sketchable)}</dd>
        </div>
        <div class="flex items-center justify-between gap-3 bg-surf px-3 py-2 text-sm">
          <dt class="text-muted">{text().t("mysekai.fixture.byConvert")}</dt>
          <dd class="font-bold">{yesNo(fixture.blueprint.byConvert)}</dd>
        </div>
      </RowList>
    </Section>
  {/if}

  {#if fixture.disassembly.length > 0}
    <Section title={text().t("mysekai.fixture.disassembly")}>
      {@render materials(fixture.disassembly)}
    </Section>
  {/if}

  {#if fixture.characterBonus}
    <Section
      title={text().t("mysekai.fixture.bonus")}
      meta={fixture.characterBonus.rate === null
        ? undefined
        : text().f("mysekai.fixture.bonusRate", { rate: number(fixture.characterBonus.rate) })}
    >
      <ul class="flex flex-wrap gap-3">
        {#each fixture.characterBonus.characterIds as id (id)}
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

  {#if fixture.colors.length > 1}
    <Section title={text().t("mysekai.fixture.colors")}>
      <ul class="flex flex-wrap gap-2">
        {#each fixture.colors as color (color)}
          <li class="flex items-center gap-1.5 font-mono text-xs">
            <span
              class="size-4 rounded-full border border-line2"
              style:background={color}
              aria-hidden="true"
            ></span>
            {color}
          </li>
        {/each}
      </ul>
    </Section>
  {/if}
</article>
