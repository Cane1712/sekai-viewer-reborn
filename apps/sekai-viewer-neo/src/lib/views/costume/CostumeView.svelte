<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  // A 3D outfit: its name, designer and release, who wears it, and its parts in the chosen
  // color (`?color=`), each with the characters who wear that part and how it is obtained.
  import CharacterList from "#lib/components/content/CharacterList.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { isUnreleased } from "#lib/spoilers.js";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { assets } from "#lib/data/assets.js";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { CostumeData } from "#lib/server/loaders/costumes.js";
  import Thumb from "../library/Thumb.svelte";
  import { useView, withParam } from "../view-context.js";

  let { data }: { data: CostumeData } = $props();
  const text = useText();
  const view = useView();

  const costume = $derived(data.costume);
  const colorId = $derived.by(() => {
    const wanted = Number(view.url().searchParams.get("color"));
    return costume.colors.some((color) => color.id === wanted)
      ? wanted
      : (costume.colors[0]?.id ?? costume.parts[0]?.colorId ?? 1);
  });
  const parts = $derived(costume.parts.filter((part) => part.colorId === colorId));
  const partLabels: Readonly<Record<string, { readonly labelKey: string }>> = {
    body: { labelKey: "costume.part.body" },
    head: { labelKey: "costume.part.head" },
    hair: { labelKey: "costume.part.hair" }
  };
  const partName = (type: string): string =>
    partLabels[type] ? text().t(partLabels[type].labelKey) : type;
</script>

<svelte:head>
  {#if view.mode === "page"}<title>{text().f("page.title", { page: costume.name })}</title>{/if}
</svelte:head>

<article class="flex flex-col gap-5 p-4 lg:p-5">
  <header class="flex items-start gap-4" data-reveal>
    <Thumb
      src={assets.costumeThumbnail(costume.thumbnailAssetBundleName, "jp")}
      alt=""
      fit="contain"
      class="lanes size-24 border border-line bg-surf"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      {#if isUnreleased(costume)}<NotOut class="self-start" />{/if}
      <h2 class="text-xl/tight font-black">{costume.name}</h2>
      {#if costume.designer}
        <p class="text-sm text-muted">
          {text().f("costume.designer", { name: costume.designer })}
        </p>
      {/if}
      {#if costume.publishedAt}
        <p class="font-mono text-xs text-muted">
          {formatDate(costume.publishedAt, text().locale)}
        </p>
      {/if}
    </div>
  </header>

  {#if costume.characterIds.length > 0}
    <Section title={text().t("costume.characters")}>
      <CharacterList ids={costume.characterIds} size={36} link />
    </Section>
  {/if}

  <Section title={text().t("costume.parts")}>
    {#if costume.colors.length > 1}
      <div class="flex flex-wrap gap-1.5" role="group" aria-label={text().t("costume.color")}>
        {#each costume.colors as color (color.id)}
          <Chip
            pressed={color.id === colorId}
            onclick={() => view.setUrl(withParam(view.url(), "color", String(color.id)))}
            >{color.name}</Chip
          >
        {/each}
      </div>
    {/if}
    <RowList>
      {#each parts as part (`${part.partType}/${part.thumbnail}`)}
        <li class="flex items-center gap-3 bg-surf px-3 py-2">
          <Thumb
            src={assets.costumeThumbnail(part.thumbnail, "jp")}
            alt=""
            fit="contain"
            class="size-16 border border-line bg-surf"
          />
          <span class="flex min-w-0 flex-1 flex-col gap-1">
            <span class="text-xs font-bold text-muted">{partName(part.partType)}</span>
            <CharacterList ids={part.characterIds} size={24} nameClass="text-xs font-bold" />
            {#if part.howToObtain}
              <span class="text-xs text-pretty">{part.howToObtain}</span>
            {/if}
          </span>
        </li>
      {/each}
    </RowList>
  </Section>
</article>
