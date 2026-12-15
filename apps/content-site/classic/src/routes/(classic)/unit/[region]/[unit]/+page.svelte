<script lang="ts">
  import "#classic/icons/routes/unit.js";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import Icon from "@iconify/svelte";
  import { getMusicJacketAssetURL } from "#lib/assets/index.js";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import { supportedRegions } from "#lib/domain/regions.js";
  import { formatUnitMemberName, splitUnitMembers } from "#lib/domain/unit-detail.js";
  import { PUBLIC_MEDIA_LAB_SITE_BASE_URL } from "$app/env/public";
  import type { UnitMember } from "#lib/server/unit-detail.js";
  import type { UnitSong } from "#classic/character-classic.js";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import ColorPreview from "#classic/components/classic/ColorPreview.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import RegionChipsRow from "#classic/components/classic/RegionChipsRow.svelte";
  import { unitLogoURL } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { characterNameText, pageContentTransText } from "#classic/content-translation.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { crossSiteHref } from "#classic/paths.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const unit = $derived(data.payload.unit);
  const roster = $derived(
    unit ? splitUnitMembers(unit.unit, data.payload.members) : { main: [], support: [] }
  );
  // The media lab's story reader has no per-unit page; its selector at
  // `/storyreader/unitStory/<unit>` does.
  const storyHref = $derived(
    PUBLIC_MEDIA_LAB_SITE_BASE_URL?.trim() && unit
      ? crossSiteHref(
          PUBLIC_MEDIA_LAB_SITE_BASE_URL,
          `/storyreader/unitStory/${encodeURIComponent(unit.unit)}`
        )
      : null
  );
  const memberHref = (member: UnitMember): string =>
    resolve("/(classic)/character/[region]/[id]", {
      region: data.region,
      id: String(member.gameCharacterId)
    });

  type SongsState = { items: UnitSong[]; loadFailed: boolean };
  // A retry fetches only the songs, so the profile and characters stay as they are.
  let songsOverride = $state<Promise<SongsState> | null>(null);
  $effect(() => {
    void data.songs;
    songsOverride = null;
  });
  const songs = $derived(songsOverride ?? data.songs);
  const retrySongs = (): void => {
    if (!data.unit) return;
    const spoiler = page.url.searchParams.get("spoiler") === "true" ? "?spoiler=true" : "";
    songsOverride = fetch(
      `${resolve("/(classic)/unit/[region]/[unit]/songs", { region: data.region, unit: data.unit })}${spoiler}`
    )
      .then(async (response) => {
        if (!response.ok) throw new Error("Unit song request failed.");
        return {
          items: ((await response.json()) as { items: UnitSong[] }).items,
          loadFailed: false
        };
      })
      .catch(() => ({ items: [], loadFailed: true }));
  };
</script>

{#snippet memberGrid(members: UnitMember[])}
  <ul class="-m-2 flex flex-wrap justify-center">
    {#each members as member (member.gameCharacterId)}
      {@const name = formatUnitMemberName(member)}
      <li class="w-6/12 p-2 md:w-4/12 lg:w-3/12">
        <a href={memberHref(member)} class="cv-link-plain block">
          <span class="cv-paper cv-elevation-1 flex flex-col items-center">
            <img
              src={getLocalCharacterThumbnailAssetURL(member.gameCharacterId) ?? ""}
              alt={characterNameText(member.gameCharacterId, name)}
              height="84"
              class="h-[84px] w-auto"
            />
            <ContentTrans
              original={name}
              contentKey={`character_name:${member.gameCharacterId}`}
              variant="subtitle1"
              align="center"
              class="font-semibold"
            />
          </span>
        </a>
      </li>
    {/each}
  </ul>
{/snippet}

{#if !unit}
  <ClassicPage title={t("shared.game.unit")} maxWidth="md">
    {#snippet head()}<meta name="robots" content="noindex" />{/snippet}
    <div class="cv-alert cv-alert--error" role="alert">
      <span class="cv-alert__message"
        >{data.payload.loadFailed ? t("unitLoadFailed") : t("unitUnavailable")}</span
      >
    </div>
  </ClassicPage>
{:else}
  {@const logo = unitLogoURL(unit.unit)}
  <ClassicPage
    title={pageContentTransText(`unit_profile:${unit.unit}.name`, unit.unitName)}
    documentTitleContext={[t("shared.game.unit")]}
    maxWidth="md"
  >
    {#if logo}
      <div class="text-center">
        <img src={logo} alt={unit.unitName} class="inline-block max-w-full" />
      </div>
    {/if}
    <GridOut>
      <DetailRow label={labels.field.id} value={data.seq ?? ""} />
      <DetailRow label={t("unit.introduction")}>
        <ContentTrans
          original={unit.profileSentence ?? ""}
          contentKey={`unit_profile:${unit.unit}.profileSentence`}
          align="right"
        />
      </DetailRow>
      <DetailRow label={t("unit.colorCode")}>
        {#if unit.colorCode}
          <span class="inline-flex items-center gap-2">
            <span>{unit.colorCode}</span>
            <ColorPreview colorCode={unit.colorCode} />
          </span>
        {/if}
      </DetailRow>
      <DetailRow label={t("unit.scenario")}>
        {#if storyHref}
          <a
            href={storyHref}
            class="cv-link-plain inline-flex items-center"
            aria-label={t("unit.scenario")}
          >
            <Icon icon="mdi:open-in-new" class="size-6" aria-hidden="true" />
          </a>
        {/if}
      </DetailRow>
      {#if data.unit}
        {@const unit = data.unit}
        <RegionChipsRow
          label={t("classic.regions")}
          regions={supportedRegions}
          current={data.region}
          hrefFor={(other) => resolve("/(classic)/unit/[region]/[unit]", { region: other, unit })}
        />
      {/if}
    </GridOut>
  </ClassicPage>

  <ClassicSection title={t("unit.characters")} maxWidth="md">
    {#if roster.main.length === 0}
      <p class="cv-body2 cv-text-secondary">{t("unitMembersEmpty")}</p>
    {:else}
      {@render memberGrid(roster.main)}
    {/if}
  </ClassicSection>

  {#if roster.support.length > 0}
    <ClassicSection title={t("unitSupportMembersTitle")} maxWidth="md">
      {@render memberGrid(roster.support)}
    </ClassicSection>
  {/if}

  <ClassicSection title={t("unit.music")}>
    {#await songs}
      <div class="flex justify-center p-4" role="status" aria-label={t("unitSongsLoading")}>
        <span class="cv-circular-progress" aria-hidden="true">
          <svg viewBox="22 22 44 44"
            ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
          >
        </span>
      </div>
    {:then result}
      {#if result.loadFailed}
        <div class="cv-alert cv-alert--error" role="alert">
          <span class="cv-alert__message">{t("unitSongsLoadFailed")}</span>
          <span class="cv-alert__action">
            <button type="button" class="cv-button cv-button--small" onclick={retrySongs}
              >{labels.retry}</button
            >
          </span>
        </div>
      {:else if result.items.length === 0}
        <p class="cv-body2 cv-text-secondary">{t("unitSongsEmpty")}</p>
      {:else}
        <ul class="-m-2 flex flex-wrap justify-center">
          {#each result.items as song (song.id)}
            <li class="w-6/12 p-2 md:w-3/12 lg:w-2/12">
              <a
                href={resolve("/(classic)/music/[region]/[id]", {
                  region: data.region,
                  id: String(song.id)
                })}
                class="cv-link-plain block h-full"
              >
                <span class="cv-paper cv-elevation-1 flex h-full flex-col gap-2">
                  {#if song.assetbundleName}
                    <img
                      src={getMusicJacketAssetURL(song.assetbundleName, data.region)}
                      alt={song.title}
                      class="block aspect-square w-full"
                      loading="lazy"
                      decoding="async"
                    />
                  {/if}
                  <span class="block">
                    <ContentTrans
                      original={song.title}
                      contentKey={`music_titles:${song.id}`}
                      variant="subtitle1"
                      align="center"
                      class="font-semibold"
                    />
                  </span>
                </span>
              </a>
            </li>
          {/each}
        </ul>
        {#if data.songTag}
          <div class="mt-2 flex justify-end">
            <a
              class="cv-button cv-button--primary"
              href={`${resolve("/(classic)/musics/[region]", { region: data.region })}?${new URLSearchParams({ music_tag: data.songTag })}`}
              aria-label={tf("unitSongsViewAllLabel", {
                unit: unit?.unitName ?? data.unit ?? ""
              })}
            >
              {t("unitSongsViewAll")}
            </a>
          </div>
        {/if}
      {/if}
    {/await}
  </ClassicSection>
{/if}
