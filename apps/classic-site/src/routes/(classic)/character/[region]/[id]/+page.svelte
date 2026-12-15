<script lang="ts">
  import "#classic/icons/routes/character.js";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { getCharacterStoryReaderHref } from "#classic/site-links.js";
  import {
    CHARACTER_COLOR_KEYS,
    characterLabelHImageURL,
    characterLabelVImageURL,
    characterTrimImageURL,
    type CharacterColorKey,
    type CharacterProfileKey
  } from "#classic/character-classic.js";
  import RegionElsewhere from "#classic/components/card/RegionElsewhere.svelte";
  import CharacterGameData from "#classic/components/character/CharacterGameData.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import ColorPreview from "#classic/components/classic/ColorPreview.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import DetailImageTabs, {
    type DetailImageTab
  } from "#classic/components/classic/DetailImageTabs.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import RegionChipsRow from "#classic/components/classic/RegionChipsRow.svelte";
  import { unitLogoURL } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { characterNameText } from "#classic/content-translation.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const character = $derived(data.payload.character);
  const id = $derived(Number(data.characterId));

  let artTab = $state("trim");
  const artTabs = $derived<DetailImageTab[]>([
    {
      value: "trim",
      label: t("character.tab.character"),
      src: characterTrimImageURL(data.region, id),
      alt: t("character.tab.character"),
      ratio: "70%"
    },
    {
      value: "labelH",
      label: t("character.tab.labelH"),
      src: characterLabelHImageURL(data.region, id),
      alt: t("character.tab.labelH"),
      contain: true,
      ratio: "30%"
    },
    {
      value: "labelV",
      label: t("character.tab.labelV"),
      src: characterLabelVImageURL(data.region, id),
      alt: t("character.tab.labelV"),
      contain: true,
      ratio: "45%"
    }
  ]);

  const colorLabel = (key: CharacterColorKey): string =>
    key === "colorCode"
      ? t("character.colorCode")
      : key === "skinColorCode"
        ? t("character.skinColorCode")
        : key === "skinShadowColorCode1"
          ? t("character.skinShadowColorCode1")
          : t("character.skinShadowColorCode2");
  const profileLabels: Record<CharacterProfileKey, () => string> = {
    characterVoice: () => t("character.profile.characterVoice"),
    birthday: () => t("character.profile.birthday"),
    height: () => t("character.profile.height"),
    school: () => t("character.profile.school"),
    schoolYear: () => t("character.profile.schoolYear"),
    hobby: () => t("character.profile.hobby"),
    specialSkill: () => t("character.profile.specialSkill"),
    favoriteFood: () => t("character.profile.favoriteFood"),
    hatedFood: () => t("character.profile.hatedFood"),
    weak: () => t("character.profile.weak"),
    introduction: () => t("character.profile.introduction")
  };
  const genderLabel = (gender: string | null): string =>
    gender === "female"
      ? t("character.gender.female")
      : gender === "male"
        ? t("character.gender.male")
        : gender === "secret"
          ? t("character.gender.secret")
          : (gender ?? "");
  const unitHref = (unit: string): string =>
    resolve("/(classic)/unit/[region]/[unit]", { region: data.region, unit });
  // Media lab reads character stories from the profile, so no profile means no link.
  const storyHref = $derived(
    character && character.profile.length > 0
      ? getCharacterStoryReaderHref(data.region, data.characterId)
      : null
  );
</script>

{#if !character}
  <ClassicPage
    title={t("shared.nav.character")}
    documentTitle={`${t("shared.nav.character")} ${data.characterId}`}
    maxWidth="md"
  >
    {#snippet head()}<meta name="robots" content="noindex" />{/snippet}
    <div class="cv-alert cv-alert--error" role="alert">
      <span class="cv-alert__message"
        >{data.payload.loadFailed
          ? t("characterDetailLoadFailed")
          : t("characterUnavailable")}</span
      >
    </div>
    <RegionElsewhere
      label={t("character.availableIn")}
      regions={data.availableIn}
      hrefFor={(other) =>
        resolve("/(classic)/character/[region]/[id]", { region: other, id: data.characterId })}
    />
  </ClassicPage>
{:else}
  <ClassicPage
    title={characterNameText(character.id, character.name)}
    documentTitleContext={[t("shared.nav.character")]}
    maxWidth="md"
  >
    <DetailImageTabs
      tabs={artTabs}
      bind:value={artTab}
      idPrefix="character-art"
      ariaLabel={t("character.tabs")}
      viewerLabels={labels.viewer}
    />
    <GridOut>
      <DetailRow label={labels.field.id} value={character.id} />
      <DetailRow label={t("character.name")}>
        <ContentTrans
          original={character.name}
          contentKey={`character_name:${character.id}`}
          align="right"
        />
      </DetailRow>
      <DetailRow label={t("character.hiragana")} value={character.ruby ?? ""} />
      {#if data.romanizedName}
        <DetailRow label={t("character.romanizedName")} value={data.romanizedName} />
      {/if}
      <DetailRow label={t("character.genderCaption")} value={genderLabel(character.gender)} />
      <DetailRow label={labels.field.unit}>
        {#if character.unit}
          {@const logo = unitLogoURL(character.unit)}
          <a href={unitHref(character.unit)} class="cv-link-plain inline-block">
            {#if logo}
              <img src={logo} alt={character.unitName ?? character.unit} class="max-h-16" />
            {:else}
              {character.unitName ?? character.unit}
            {/if}
          </a>
        {/if}
      </DetailRow>
      {#each CHARACTER_COLOR_KEYS as key (key)}
        {@const color = character.colors[key]}
        <DetailRow label={colorLabel(key)}>
          {#if color}
            <span class="inline-flex items-center gap-2">
              <span class="uppercase">{color}</span>
              <ColorPreview colorCode={color} />
            </span>
          {/if}
        </DetailRow>
      {/each}
      <RegionChipsRow
        label={t("classic.regions")}
        regions={data.regions}
        current={data.region}
        hrefFor={(other) =>
          resolve("/(classic)/character/[region]/[id]", {
            region: other,
            id: String(character.id)
          })}
      />
    </GridOut>
  </ClassicPage>

  <ClassicSection title={t("character.profileTitle")} maxWidth="md">
    <GridOut>
      {#each character.profile as row (row.key)}
        <DetailRow label={profileLabels[row.key]()}>
          <ContentTrans
            original={row.value}
            contentKey={`character_profile:${character.id}.${row.key}`}
            align="right"
            class="whitespace-pre-line"
          />
        </DetailRow>
      {/each}
      <DetailRow label={t("character.scenario")}>
        {#if storyHref}
          <a
            href={storyHref}
            class="cv-link-plain inline-flex items-center"
            aria-label={t("character.scenario")}
          >
            <Icon icon="mdi:open-in-new" class="size-6" aria-hidden="true" />
          </a>
        {/if}
      </DetailRow>
    </GridOut>
  </ClassicSection>

  {#if character.supportUnits.length > 0}
    <ClassicSection title={labels.field.supportUnit}>
      <ul class="-m-2 flex flex-wrap justify-center">
        {#each character.supportUnits as supportUnit (supportUnit.unit)}
          {@const logo = unitLogoURL(supportUnit.unit)}
          <li class="w-6/12 p-2 md:w-4/12">
            <a href={unitHref(supportUnit.unit)} class="cv-link-plain block">
              <span class="cv-paper cv-elevation-1 flex flex-col flex-nowrap items-center">
                {#if logo}
                  <img src={logo} alt="" class="max-h-16 max-w-full" />
                {/if}
                <span class="cv-subtitle1 cv-text-primary text-center font-semibold"
                  >{supportUnit.unitName}</span
                >
              </span>
            </a>
          </li>
        {/each}
      </ul>
    </ClassicSection>
  {/if}

  <ClassicSection title={t("character.gameData")}>
    <CharacterGameData
      region={data.region}
      characterId={character.id}
      locale={text.locale}
      {t}
      ranks={data.characterRanks}
      missions={data.characterMissions}
      labels={{
        loading: labels.loading,
        loadError: t("character.gameDataError"),
        retry: labels.retry
      }}
    />
  </ClassicSection>
{/if}
