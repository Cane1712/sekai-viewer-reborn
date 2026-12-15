<script lang="ts">
  import { resolve } from "$app/paths";
  import { characterSelectImageURL } from "#classic/character-classic.js";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import { unitLogoURL } from "#classic/components/classic/filter-icons.js";
  import { characterNameText } from "#classic/content-translation.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);

  const groups = $derived(data.catalogue.groups);
  const unitCount = $derived(groups.filter((group) => group.unit !== null).length);
  const characterCount = $derived(groups.reduce((sum, group) => sum + group.characters.length, 0));
</script>

{#snippet characterTiles(characters: { id: number; name: string }[])}
  <ul class="-m-2 mb-[1em] flex flex-wrap justify-center">
    {#each characters as character (character.id)}
      {@const name = characterNameText(character.id, character.name)}
      <li class="w-3/12 p-2 md:w-2/12">
        <a
          href={resolve("/(classic)/character/[region]/[id]", {
            region: data.region,
            id: String(character.id)
          })}
          class="cv-link-plain block"
        >
          <img
            src={characterSelectImageURL(data.region, character.id)}
            alt={name}
            title={name}
            class="block w-full cursor-pointer"
            loading="lazy"
            decoding="async"
          />
        </a>
      </li>
    {/each}
  </ul>
{/snippet}

<ClassicPage title={t("shared.nav.character")} documentTitle={t("character.list.documentTitle")}>
  {#if data.catalogue.loadFailed}
    <div class="cv-alert cv-alert--error" role="alert">
      <span class="cv-alert__message">{t("characterListLoadFailed")}</span>
    </div>
  {:else if characterCount === 0}
    <p class="cv-body1 cv-text-secondary text-center">{t("characterListEmpty")}</p>
  {:else}
    <p class="cv-body2 cv-text-secondary mb-2 text-center">
      {tf("characterListSummary", { units: unitCount, count: characterCount })}
    </p>
    <div class="flex flex-col gap-2">
      {#each groups as group (group.key)}
        {@const logo = group.unit ? unitLogoURL(group.unit) : null}
        {@const label = group.unitName ?? t("characterUnassignedGroup")}
        <section class="flex flex-col" aria-labelledby={`characters-${group.key}`}>
          <h2 id={`characters-${group.key}`} class="my-[0.3em] flex justify-center">
            {#if group.unit}
              <a
                href={resolve("/(classic)/unit/[region]/[unit]", {
                  region: data.region,
                  unit: group.unit
                })}
                class="cv-link-plain"
              >
                {#if logo}
                  <img src={logo} alt={label} class="h-12 w-auto md:h-24" />
                {:else}
                  <span class="cv-h6">{label}</span>
                {/if}
              </a>
            {:else}
              <span class="cv-h6">{label}</span>
            {/if}
          </h2>
          <p class="cv-caption cv-text-secondary text-center">
            {tf("characterUnitMemberCount", { count: group.characters.length })}
          </p>
          {@render characterTiles(group.characters)}
        </section>
      {/each}
    </div>
  {/if}
</ClassicPage>
