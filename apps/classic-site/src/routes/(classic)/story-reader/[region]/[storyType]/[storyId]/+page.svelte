<!-- A MySekai talk shows as MysekaiStoryDisplay. The story data is Reborn's load. -->
<script lang="ts">
  import "#classic/icons/routes/story-reader.js";
  import { Accordion } from "@platform/ui-classic";
  import { getStorySourceHref } from "#classic/site-links.js";
  import { localCharacterAvatarUrl } from "#media-lab/lib/story/character-avatar.js";
  import { uniqueCastByName } from "#media-lab/lib/story/scenario-rows.js";
  import MysekaiStoryDisplay from "#classic/components/story/classic/MysekaiStoryDisplay.svelte";
  import StoryBreadcrumbs from "#classic/components/story/classic/StoryBreadcrumbs.svelte";
  import StoryEpisodeNav from "#classic/components/story/classic/StoryEpisodeNav.svelte";
  import StoryReaderActions from "#classic/components/story/classic/StoryReaderActions.svelte";
  import StoryReaderSnippets from "#classic/components/story/classic/StoryReaderSnippets.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { createPageTitle } from "#classic/page-title.js";
  import { pageContentTransText } from "#classic/story/content-translation.svelte.js";
  import {
    readerHref,
    selectorCrumbs,
    storyTypeCategory,
    type ReaderStoryType
  } from "#classic/story/classic-story.js";
  import {
    categoryLabels,
    mysekaiTalkLabels,
    readerExtraLabels,
    readerNavLabels,
    readerStateLabels,
    selectorLabels,
    snippetLabels,
    storyHeaderLabels
  } from "#classic/story/story-reader-labels.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const text = getClassicText();
  const translate = $derived(text.t);
  const labels = $derived(selectorLabels(translate, text.locale));
  const states = $derived(readerStateLabels(translate));
  const mysekaiLabels = $derived(mysekaiTalkLabels(translate));
  const storyType = $derived(data.identity.storyType as ReaderStoryType);
  // Another story on this page starts a fresh reader, so no sound of the last one keeps playing.
  const identityKey = $derived(
    `${data.identity.region}/${data.identity.storyType}/${data.identity.storyId}`
  );
  const category = $derived(storyTypeCategory(storyType));
  const translated = (crumb: { label: string; contentKey?: string }): string =>
    crumb.contentKey ? pageContentTransText(crumb.contentKey, crumb.label) : crumb.label;
  const crumbs = $derived(
    [
      ...selectorCrumbs({
        kind: "text",
        rootLabel: labels.title,
        category,
        categoryLabel: categoryLabels(translate)[category],
        region: data.identity.region
      }),
      ...(data.trail ?? [{ label: data.identity.storyId }])
    ].map((crumb: { label: string; href?: string; contentKey?: string }) => ({
      ...crumb,
      label: translated(crumb)
    }))
  );
  const isCharacter = $derived(storyType === "character" || storyType === "profile");
  const bannerUrl = $derived(
    isCharacter ? localCharacterAvatarUrl(Number(data.identity.storyId)) : data.story?.bannerUrl
  );
  const headerLabels = $derived(storyHeaderLabels(translate));
  const navLabels = $derived(readerNavLabels(translate));
  const extraLabels = $derived(readerExtraLabels(translate));
  // The cast list is collapsed under the header.
  const castMembers = $derived(uniqueCastByName(data.cast ?? []));
  let castOpen = $state(false);
  // MySekai talks have no Live2D reader.
  const live2dHref = $derived(
    storyType === "mysekai-talk"
      ? null
      : readerHref("live2d", data.identity.region, storyType, data.identity.storyId)
  );
  const sourceHref = $derived(
    getStorySourceHref(data.identity.region, data.storySource ?? undefined)
  );
  const sourceLabel = $derived(data.storySource ? navLabels.source[data.storySource.kind] : "");
  const textHrefFor = (storyId: string): string =>
    readerHref("text", data.identity.region, storyType, storyId);
  const titleParts = $derived.by((): string[] => {
    const story = data.story;
    const episodeTitle = story?.episodeTitle
      ? translated({ label: story.episodeTitle, contentKey: story.titleKeys?.episode })
      : "";
    const chapterTitle = story?.chapterTitle
      ? translated({ label: story.chapterTitle, contentKey: story.titleKeys?.chapter })
      : "";
    switch (storyType) {
      case "character":
      case "profile":
        return [headerLabels.introduction];
      case "event": {
        const episodeNo = data.identity.storyId.split("-")[1];
        return episodeTitle ? [episodeNo ? `${episodeNo} - ${episodeTitle}` : episodeTitle] : [];
      }
      case "card":
        return episodeTitle ? [episodeTitle] : [];
      default:
        return [chapterTitle, episodeTitle].filter((part) => !!part);
    }
  });
</script>

<svelte:head>
  <title>{createPageTitle(crumbs.at(-1)?.label, labels.title)}</title>
</svelte:head>

<h1 class="cv-page-header">{labels.title}</h1>
<StoryBreadcrumbs {crumbs} label={labels.breadcrumb} />

{#key identityKey}
  <div class="cv-container-content">
    {#if data.mysekaiTalk}
      <MysekaiStoryDisplay talk={data.mysekaiTalk} labels={mysekaiLabels} />
    {:else if data.readerStatus === "mysekai-unavailable" || data.readerStatus === "mysekai-load-error"}
      <div
        class={`cv-alert ${data.readerStatus === "mysekai-unavailable" ? "cv-alert--info" : "cv-alert--error"}`}
        role="alert"
      >
        <div class="cv-alert__message">
          {data.readerStatus === "mysekai-unavailable"
            ? mysekaiLabels.unavailable
            : mysekaiLabels.loadError}
        </div>
      </div>
    {:else if data.readerStatus === "ok"}
      {#snippet actions(className: string)}
        <StoryReaderActions
          class={className}
          switchHref={live2dHref}
          switchLabel={navLabels.toLive2d}
          switchIcon="mdi:drama-masks"
          {sourceHref}
          {sourceLabel}
          externalLabel={navLabels.external}
        />
      {/snippet}
      {#if storyType !== "area-talk"}
        <div class="cv-paper cv-elevation-1 relative py-3" data-story-header>
          {@render actions("absolute top-1 right-1")}
          <div class="flex flex-wrap items-stretch justify-around gap-y-2">
            <div
              class={[
                "px-1",
                isCharacter ? "w-6/12 sm:w-3/12 lg:w-2/12" : "w-8/12 sm:w-4/12 lg:w-3/12"
              ]}
            >
              {#if bannerUrl}
                <img class="block w-full" src={bannerUrl} alt="" />
              {/if}
            </div>
            <div class="flex w-full flex-col items-center justify-center gap-2 px-1 sm:w-6/12">
              {#each titleParts as part (part)}
                <p class="cv-body1 text-center">{part}</p>
              {/each}
              {#if data.story?.releaseCondition}
                <div
                  class="flex flex-wrap items-center justify-center gap-2"
                  data-release-condition
                >
                  <span class="cv-chip"
                    ><span class="cv-chip__label">{headerLabels.releaseCondition}</span></span
                  >
                  <p class="cv-body1 text-center">{data.story.releaseCondition}</p>
                </div>
              {/if}
            </div>
          </div>
        </div>
      {:else}
        {@render actions("justify-end")}
      {/if}
      {#if castMembers.length > 0}
        <Accordion bind:expanded={castOpen} title={extraLabels.cast} class="mt-2" headingLevel={2}>
          <ul class="flex list-none flex-wrap gap-2 p-0" data-story-cast>
            {#each castMembers as member (member.name)}
              {@const avatarUrl = member.characterId
                ? localCharacterAvatarUrl(member.characterId)
                : null}
              <li class="cv-chip">
                <span class="cv-chip__avatar cv-avatar" aria-hidden="true">
                  {#if avatarUrl}
                    <img src={avatarUrl} alt="" loading="lazy" />
                  {:else}
                    {member.name.slice(0, 1)}
                  {/if}
                </span>
                <span class="cv-chip__label">{member.name}</span>
              </li>
            {/each}
          </ul>
        </Accordion>
      {/if}
      <StoryEpisodeNav
        class="my-2"
        neighbors={data.neighbors ?? undefined}
        hrefFor={textHrefFor}
        labels={navLabels.nav}
      />
      <StoryReaderSnippets
        rows={data.rows ?? []}
        labels={snippetLabels(translate)}
        extra={extraLabels}
      />
      <StoryEpisodeNav
        class="my-2"
        neighbors={data.neighbors ?? undefined}
        hrefFor={textHrefFor}
        labels={navLabels.nav}
      />
    {:else}
      <div
        class={`cv-alert ${data.readerStatus === "region-unavailable" || data.readerStatus === "unsupported-story" ? "cv-alert--info" : "cv-alert--error"}`}
        role="alert"
      >
        <div class="cv-alert__message">
          {data.readerStatus === "region-unavailable"
            ? states.regionUnavailable
            : data.readerStatus === "unsupported-story"
              ? states.unsupported
              : data.readerStatus === "scenario-error"
                ? states.scenarioError
                : states.unavailable}
        </div>
      </div>
    {/if}
  </div>
{/key}
