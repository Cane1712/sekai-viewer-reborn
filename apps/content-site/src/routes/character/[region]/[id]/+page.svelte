<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import {
    STAGE_CARD_CLASS,
    STAGE_PADDING_CLASS,
    STAGE_TITLE_CLASS
  } from "#lib/styles/stage-card.js";
  import { browser } from "$app/env";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import Icon from "@iconify/svelte";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import { getCardThumbnailAssetURL } from "#lib/assets/index.js";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import { getCardListViewFromSearchParams, withCardListView } from "#lib/card-list-view.js";
  import { resolveCardTrained } from "#lib/components/card/card-presentation.js";
  import CharacterMissionsCard from "#lib/components/character/CharacterMissionsCard.svelte";
  import ViewAllLink from "#lib/components/shared/ViewAllLink.svelte";
  import CharacterRankCard from "#lib/components/character/CharacterRankCard.svelte";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import {
    CardThumbnail,
    PlaceholderImage,
    TabRowSkeleton,
    UnitIconBadge
  } from "@platform/ui-shell";
  import { resolveCanonicalUnitSlug, resolveUnitLogoUrl } from "#lib/domain/unit-icon.js";
  import { formatShortDate } from "#lib/domain/home-latest.js";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import {
    getVisibleRomanizedName,
    type CharacterDetail,
    type CharacterRelatedCard
  } from "#lib/domain/character.js";
  import { regionLabels, supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
  import { getComposedCardThumbnailURL } from "#lib/composed-image.js";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { getCharacterStoryReaderHref } from "#lib/media-lab-site.js";
  import type { PageData } from "./$types";

  const dateTimeFormat = getDateTimeFormatContext();

  let { data }: { data: PageData } = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common", "character", "card", "error"]);
  let messages = $state<Record<string, string>>(getInitialMessages());
  let requestId = 0;
  const translate = $derived(createI18nTranslator(data.uiLocale, messages));
  const t = (key: string, fallback: string): string => translate(key, fallback);
  // Media lab resolves character stories from characterProfiles, so a missing profile hides the link.
  const characterStoryReaderHref = (character: CharacterDetail): string | null =>
    character.profile ? getCharacterStoryReaderHref(data.region, data.characterId) : null;
  const listHref = (): string => resolve("/characters/[region]", { region: data.region });
  const cardsHref = (): string =>
    withCardListView(
      `${resolve("/cards/[region]", { region: data.region })}?character=${encodeURIComponent(data.characterId)}`,
      getCardListViewFromSearchParams(page.url.searchParams)
    );
  const breadcrumbs = (name: string) => [
    { label: t("shared.shell.home", "Home"), href: resolve("/") },
    { label: t("navigation.characters", "Characters"), href: listHref() },
    { label: name }
  ];
  const currentRegionOption = (): RegionBadgeOption[] => [
    { key: data.region, label: regionLabels[data.region], active: true }
  ];
  const regionOptions = (available: SupportedRegion[]): RegionBadgeOption[] =>
    supportedRegions
      .filter((region) => available.includes(region) || region === data.region)
      .map((region) =>
        region === data.region
          ? { key: region, label: regionLabels[region], active: true }
          : {
              key: region,
              label: regionLabels[region],
              href: resolve("/character/[region]/[id]", { region, id: data.characterId }),
              active: false
            }
      );
  const rarityValue = (type: string | null): number =>
    type === "rarity_birthday" ? 1 : Number(type?.match(/\d+/)?.[0] ?? 0);
  const trained = (card: CharacterRelatedCard): boolean =>
    resolveCardTrained(
      card,
      card.rarityType === "rarity_birthday" && card.initialSpecialTrainingStatus === "done"
    );
  const cardSrc = (card: CharacterRelatedCard): string | null =>
    card.assetBundleName
      ? getCardThumbnailAssetURL(card.assetBundleName, trained(card), "jp")
      : null;
  const cardFallbackSrc = (card: CharacterRelatedCard): string | null =>
    card.assetBundleName && data.region !== "jp"
      ? getCardThumbnailAssetURL(card.assetBundleName, trained(card), data.region)
      : null;
  const latestRelatedCards = (cards: CharacterRelatedCard[]): CharacterRelatedCard[] =>
    cards.slice(0, 12);
  const viewAllCardsLabel = (total: number | null): string =>
    total === null
      ? t("characterViewAllCards", "View all")
      : t("characterViewAllCardsWithCount", "View all {count} cards").replace(
          "{count}",
          String(total)
        );
  // The header facts row shows birthday, height, voice and unit; the profile panel lists the rest.
  const profileFactRows = (character: CharacterDetail): [string, string][] => {
    const profile = character.profile;
    if (!profile) return [];
    return [
      [t("characterSchoolLabel", "School"), profile.school],
      [t("characterSchoolYearLabel", "School year"), profile.schoolYear],
      [t("characterHobbyLabel", "Hobby"), profile.hobby],
      [t("characterSpecialSkillLabel", "Special skill"), profile.specialSkill],
      [t("characterFavoriteFoodLabel", "Favorite food"), profile.favoriteFood],
      [t("characterHatedFoodLabel", "Disliked food"), profile.hatedFood],
      [t("characterWeaknessLabel", "Weakness"), profile.weak]
    ].filter((row): row is [string, string] => row[1] !== null);
  };
  const headerFacts = (
    character: CharacterDetail
  ): { key: "birthday" | "height" | "voice" | "unit"; label: string; value: string }[] => {
    const unavailable = t("shared.status.notAvailable", "Not available");
    return [
      {
        key: "birthday",
        label: t("characterBirthdayLabel", "Birthday"),
        value: character.profile?.birthday ?? unavailable
      },
      {
        key: "height",
        label: t("characterHeightLabel", "Height"),
        value: character.height === null ? unavailable : `${character.height} cm`
      },
      {
        key: "voice",
        label: t("characterVoiceLabel", "Voice"),
        value: character.profile?.characterVoice ?? unavailable
      },
      {
        key: "unit",
        label: t("shared.game.unit", "Unit"),
        value: character.unitName ?? unavailable
      }
    ];
  };
  // Dividers for the facts row: one row of four from md, a 2x2 grid below it.
  const factCellBorderClass = [
    "",
    "border-s",
    "border-t md:border-t-0 md:border-s",
    "border-s border-t md:border-t-0"
  ];
  // Hero layout shared by the loaded header and its loading placeholder: avatar, name, and
  // the action buttons (their own row below md).
  // The stage card without a backdrop: the avatar and unit logo keep their sizes.
  const HERO_GRID_CLASS = `grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-6 ${STAGE_PADDING_CLASS}`;
  const HERO_FACT_CELL_CLASS = "min-w-0 border-(--archive-border-subtle) px-4 py-3 md:px-8";
  const HERO_ACTIONS_CLASS = "col-span-full flex flex-wrap gap-2 md:col-span-1 md:justify-end";
  const sectionTabs = ["profile", "rank", "missions"] as const;
  type SectionTab = (typeof sectionTabs)[number];
  let activeSection = $state<SectionTab>("profile");
  const sectionTabId = (tab: SectionTab): string => `character-section-tab-${tab}`;
  const sectionPanelId = (tab: SectionTab): string => `character-section-panel-${tab}`;
  const sectionLabel = (tab: SectionTab): string =>
    tab === "profile"
      ? t("characterProfileTitle", "Profile")
      : tab === "rank"
        ? t("characterRankTitle", "Character Rank")
        : t("characterMissionsTitle", "Character Missions");
  const handleSectionKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, sectionTabs.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = sectionTabs[nextIndex]!;
    activeSection = nextTab;
    document.getElementById(sectionTabId(nextTab))?.focus();
  };

  $effect(() => {
    const id = ++requestId;
    if (browser)
      void Promise.resolve(data.i18nMessages)
        .then((next) => {
          if (id === requestId) messages = next;
        })
        .catch(() => {});
  });
</script>

<svelte:head>
  {#await data.payload}<title
      >{createPageTitle(`${t("shared.game.character", "Character")} ${data.characterId}`)}</title
    >{:then result}<title
      >{result.character?.name
        ? createPageTitle(result.character.name, t("navigation.characters", "Characters"))
        : createPageTitle(`${t("shared.game.character", "Character")} ${data.characterId}`)}</title
    >{#if !result.character}<meta name="robots" content="noindex" />{/if}{/await}
</svelte:head>

<section use:swipeRegion class="content-page-shell gap-4 px-2">
  {#await data.payload}
    <PageHeader breadcrumbs={breadcrumbs(`#${data.characterId}`)} breadcrumbClass="md:max-w-[68%]"
      >{#snippet actions()}
        {#await data.availableRegions}
          <RegionBadgeSwitch options={currentRegionOption()} />
        {:then available}
          <RegionBadgeSwitch options={regionOptions(available)} />
        {:catch}
          <RegionBadgeSwitch options={currentRegionOption()} />
        {/await}
      {/snippet}</PageHeader
    >
    <div role="status" aria-busy="true" aria-label={t("detailLoading", "Loading details...")}>
      <div class="flex flex-col gap-4" aria-hidden="true">
        <div class={STAGE_CARD_CLASS}>
          <div class="skeleton h-1 rounded-none"></div>
          <div class={HERO_GRID_CLASS}>
            <div class="skeleton size-18 shrink-0 rounded-full md:size-28"></div>
            <div class="flex min-w-0 flex-col gap-2">
              <div class="flex items-center gap-2.5">
                <div class="skeleton h-8 w-28 rounded-lg"></div>
                <div class="skeleton h-4 w-8 rounded"></div>
              </div>
              <div class="skeleton h-8 w-2/3 rounded md:h-9"></div>
              <div class="skeleton h-4 w-1/3 rounded"></div>
            </div>
            <div class={HERO_ACTIONS_CLASS}>
              <div class="skeleton h-11 w-44 rounded-lg"></div>
              <div class="skeleton h-11 w-28 rounded-lg"></div>
            </div>
          </div>
          <div
            class="grid grid-cols-2 gap-4 border-t border-(--archive-border-subtle) px-4 py-3 md:grid-cols-4 md:px-8"
          >
            {#each Array(4) as _, index (index)}
              <div class="space-y-1.5">
                <div class="skeleton h-3 w-14 rounded"></div>
                <div class="skeleton h-5 w-24 max-w-full rounded"></div>
              </div>
            {/each}
          </div>
        </div>
        <TabRowSkeleton count={sectionTabs.length} />
        <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div class="skeleton h-64 rounded-lg"></div>
          <div class="skeleton h-48 rounded-lg"></div>
        </div>
      </div>
    </div>
  {:then result}
    <PageHeader
      breadcrumbs={breadcrumbs(result.character?.name ?? `#${data.characterId}`)}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}
        {#await data.availableRegions}
          <RegionBadgeSwitch options={currentRegionOption()} />
        {:then available}
          <RegionBadgeSwitch options={regionOptions(available)} />
        {:catch}
          <RegionBadgeSwitch options={currentRegionOption()} />
        {/await}
      {/snippet}
    </PageHeader>

    {#if result.loadFailed}
      <div class="alert alert-error" role="alert">
        <Icon icon="mdi:alert-circle-outline" class="size-5" aria-hidden="true" />{t(
          "characterDetailLoadFailed",
          "Character data could not be loaded."
        )}
      </div>
    {:else if !result.character}
      <div class="alert alert-error" role="alert">
        {t("characterUnavailable", "This character is not available in the selected region.")}
      </div>
    {:else}
      {@const character = result.character}
      {@const unitSlug = character.unit ? resolveCanonicalUnitSlug(character.unit) : null}
      {@const unitLogoUrl = unitSlug ? resolveUnitLogoUrl(unitSlug) : null}
      {@const unitHref = unitSlug
        ? resolve("/unit/[region]/[unit]", { region: data.region, unit: unitSlug })
        : null}
      {@const storyHref = characterStoryReaderHref(character)}
      {@const romanizedName = getVisibleRomanizedName(character)}
      {@const facts = headerFacts(character)}
      {@const profileFacts = profileFactRows(character)}
      <article
        class={STAGE_CARD_CLASS}
        style:--character-accent={character.unitRecord?.colorCode ?? "var(--color-primary)"}
        aria-labelledby="character-name"
      >
        <div class="h-1 bg-(--character-accent)" aria-hidden="true"></div>
        <div class={HERO_GRID_CLASS}>
          <CharacterAvatar
            src={getLocalCharacterThumbnailAssetURL(character.id)}
            label={character.name}
            characterId={character.id}
            accentColor={character.unitRecord?.colorCode}
            decorative
            variant="default"
            class="size-18! border-4! bg-base-100 md:size-28!"
            imageClass="size-full object-contain"
          />
          <div class="min-w-0">
            <div
              class="mb-2 flex flex-wrap items-center gap-2.5 text-sm text-(--archive-text-muted)"
            >
              {#if unitLogoUrl}
                <span
                  class="relative flex h-8 items-center rounded-lg border border-base-content/10 bg-(--archive-surface-asset-backdrop) px-2 py-1"
                >
                  <PlaceholderImage
                    placeholder="parent"
                    src={unitLogoUrl}
                    alt=""
                    aria-hidden="true"
                    class="h-full w-auto max-w-32 object-contain"
                  />
                </span>
              {/if}
              <span>#{character.id}</span>
            </div>
            <h1 id="character-name" class={STAGE_TITLE_CLASS} data-i18n-keep>
              {character.name}
            </h1>
            {#if romanizedName}
              <p class="mt-0.5 wrap-break-word text-sm text-(--archive-text-muted)" lang="ja-Latn">
                {romanizedName}
              </p>
            {/if}
          </div>
          <div class={HERO_ACTIONS_CLASS}>
            {#if storyHref}
              <a
                href={storyHref}
                target="_blank"
                rel="noopener noreferrer"
                class="btn btn-primary min-h-11 rounded-lg"
              >
                {t("characterStoryReaderLink", "Read character story")}
                <Icon icon="mdi:open-in-new" class="size-4" aria-hidden="true" />
              </a>
            {/if}
            <a href={cardsHref()} class="btn min-h-11 rounded-lg">
              {t("characterAllCardsAction", "All cards")}
              <Icon icon="mdi:arrow-right" class="size-4 rtl:-scale-x-100" aria-hidden="true" />
            </a>
          </div>
        </div>
        <dl class="grid grid-cols-2 border-t border-(--archive-border-subtle) md:grid-cols-4">
          {#each facts as fact, index (fact.key)}
            <div class={`${HERO_FACT_CELL_CLASS} ${factCellBorderClass[index] ?? ""}`}>
              <dt class="text-xs text-(--archive-text-muted)">{fact.label}</dt>
              <dd
                class="mt-0.5 wrap-break-word text-sm font-bold text-(--archive-text-strong) sm:text-base"
              >
                {#if fact.key === "unit" && unitHref}
                  <a
                    href={unitHref}
                    class="-my-2 inline-flex min-h-11 items-center gap-2 rounded-lg text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    {#if character.unit}<UnitIconBadge unit={character.unit} variant="sm" />{/if}
                    <span class="min-w-0 wrap-break-word">{fact.value}</span>
                    <Icon
                      icon="mdi:chevron-right"
                      class="size-4 shrink-0 rtl:-scale-x-100"
                      aria-hidden="true"
                    />
                  </a>
                {:else}
                  {fact.value}
                {/if}
              </dd>
            </div>
          {/each}
        </dl>
      </article>

      <div
        role="tablist"
        aria-label={t("characterSectionsLabel", "Character sections")}
        class="tabs tabs-border flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle)"
        data-swipe-region-skip
      >
        {#each sectionTabs as tab, index (tab)}
          <button
            id={sectionTabId(tab)}
            type="button"
            role="tab"
            aria-selected={activeSection === tab}
            aria-controls={sectionPanelId(tab)}
            tabindex={activeSection === tab ? 0 : -1}
            class={`tab min-h-11 shrink-0 whitespace-nowrap font-semibold ${activeSection === tab ? "tab-active" : "text-(--archive-text-muted)"}`}
            onclick={() => (activeSection = tab)}
            onkeydown={(event) => handleSectionKeydown(event, index)}
          >
            {sectionLabel(tab)}
          </button>
        {/each}
      </div>

      <div
        id={sectionPanelId("profile")}
        role="tabpanel"
        tabindex="0"
        aria-labelledby={sectionTabId("profile")}
        hidden={activeSection !== "profile"}
        class={`grid grid-cols-1 gap-4 ${profileFacts.length > 0 ? "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start" : ""}`}
      >
        <div class="flex min-w-0 flex-col gap-4">
          {#if character.profile?.introduction}
            <section
              class="card content-card-shell shadow-sm"
              aria-labelledby="character-introduction-title"
            >
              <div class="card-body gap-3 p-4 sm:p-5">
                <h2
                  id="character-introduction-title"
                  class="text-base font-bold text-(--archive-text-strong)"
                >
                  {t("characterIntroductionLabel", "Introduction")}
                </h2>
                <p
                  class="whitespace-pre-line wrap-break-word text-sm/7 text-(--archive-text-default)"
                >
                  {character.profile.introduction}
                </p>
              </div>
            </section>
          {/if}
          <section
            class="card content-card-shell shadow-sm"
            aria-labelledby="character-related-cards-title"
          >
            <div class="card-body gap-3 p-4 sm:p-5">
              <div class="flex items-center justify-between gap-3">
                <h2
                  id="character-related-cards-title"
                  class="text-base font-bold text-(--archive-text-strong)"
                >
                  {t("characterLatestCardsTitle", "Latest cards")}
                </h2>
                <ViewAllLink
                  href={cardsHref()}
                  label={viewAllCardsLabel(character.relatedCardTotal)}
                />
              </div>
              {#if latestRelatedCards(character.relatedCards).length > 0}
                <ul class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                  {#each latestRelatedCards(character.relatedCards) as card (card.id)}
                    {@const releaseDate = formatShortDate(
                      card.releaseAt,
                      data.uiLocale,
                      dateTimeFormat
                    )}
                    <li class="min-w-0">
                      <a
                        href={resolve("/card/[region]/[id]", { region: data.region, id: card.id })}
                        class="group flex h-full flex-col gap-1.5 rounded-lg p-1.5 outline-none transition-[transform,background-color] duration-150 hover-lift hover:bg-base-content/5 focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
                      >
                        <CardThumbnail
                          src={cardSrc(card)}
                          fallbackSrc={cardFallbackSrc(card)}
                          alt=""
                          fallbackLabel={`#${card.id}`}
                          trained={trained(card)}
                          attr={card.attr}
                          rarityType={card.rarityType}
                          rarityCount={rarityValue(card.rarityType)}
                          composedSrc={getComposedCardThumbnailURL(
                            card,
                            data.region,
                            trained(card)
                          )}
                          loadMode="visible"
                          maxSize={112}
                          containerClass="relative mx-auto aspect-square w-full overflow-hidden rounded-lg bg-base-200"
                        />
                        <span
                          class="line-clamp-2 text-center text-xs/4 font-semibold text-(--archive-text-strong) group-hover:text-primary"
                        >
                          {card.prefix ?? `#${card.id}`}
                        </span>
                        {#if releaseDate}
                          <span class="text-center text-xs text-(--archive-text-muted)"
                            >{releaseDate}</span
                          >
                        {/if}
                      </a>
                    </li>
                  {/each}
                </ul>
              {:else}<div class="content-card-inset rounded-lg p-6 text-center text-sm opacity-65">
                  {t("characterCardsEmpty", "No related cards were found.")}
                </div>{/if}
            </div>
          </section>
        </div>
        {#if profileFacts.length > 0}
          <section
            class="card content-card-shell shadow-sm"
            aria-labelledby="character-profile-facts-title"
          >
            <div class="card-body gap-3 p-4 sm:p-5">
              <h2
                id="character-profile-facts-title"
                class="text-base font-bold text-(--archive-text-strong)"
              >
                {t("characterDetailTitle", "Character details")}
              </h2>
              <dl class="grid grid-cols-2 gap-x-4 gap-y-3">
                {#each profileFacts as row (row[0])}
                  <div class="min-w-0">
                    <dt class="text-xs text-(--archive-text-muted)">{row[0]}</dt>
                    <dd
                      class="mt-0.5 wrap-break-word text-sm font-semibold text-(--archive-text-strong)"
                    >
                      {row[1]}
                    </dd>
                  </div>
                {/each}
              </dl>
            </div>
          </section>
        {/if}
      </div>

      <div
        id={sectionPanelId("rank")}
        role="tabpanel"
        tabindex="0"
        aria-labelledby={sectionTabId("rank")}
        hidden={activeSection !== "rank"}
      >
        <CharacterRankCard
          hideTitle
          ranks={data.characterRanks}
          region={data.region}
          locale={data.uiLocale}
          {t}
        />
      </div>

      <div
        id={sectionPanelId("missions")}
        role="tabpanel"
        tabindex="0"
        aria-labelledby={sectionTabId("missions")}
        hidden={activeSection !== "missions"}
      >
        <CharacterMissionsCard
          hideTitle
          missions={data.characterMissions}
          locale={data.uiLocale}
          region={data.region}
          viewAllHref={`${resolve("/missions/[region]", { region: data.region })}?family=characterMissionV2s&character=${encodeURIComponent(character.id)}`}
          {t}
        />
      </div>
    {/if}
  {/await}
</section>
