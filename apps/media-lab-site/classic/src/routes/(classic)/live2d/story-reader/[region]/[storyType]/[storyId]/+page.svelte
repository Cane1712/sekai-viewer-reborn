<script lang="ts">
  import "#classic/icons/routes/live2d.js";
  import { getContentSiteSourceHref } from "#lib/content-site.js";
  import StoryBreadcrumbs from "#classic/components/story/classic/StoryBreadcrumbs.svelte";
  import StoryEpisodeNav from "#classic/components/story/classic/StoryEpisodeNav.svelte";
  import StoryReaderActions from "#classic/components/story/classic/StoryReaderActions.svelte";
  import StoryReaderLive2DContent from "#classic/components/story/classic/StoryReaderLive2DContent.svelte";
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
    live2dLabels,
    playerControlLabels,
    readerNavLabels,
    readerStateLabels,
    selectorLabels
  } from "#classic/story/story-reader-labels.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const translate = $derived(text.t);
  const labels = $derived(selectorLabels(translate, text.locale));
  const states = $derived(readerStateLabels(translate));
  const storyType = $derived(data.identity.storyType as ReaderStoryType);
  const category = $derived(storyTypeCategory(storyType));
  const crumbs = $derived(
    [
      ...selectorCrumbs({
        kind: "live2d",
        rootLabel: labels.title,
        category,
        categoryLabel: categoryLabels(translate)[category],
        region: data.identity.region
      }),
      ...(data.trail ?? [{ label: data.identity.storyId }])
    ].map((crumb: { label: string; href?: string; contentKey?: string }) => ({
      ...crumb,
      label: crumb.contentKey ? pageContentTransText(crumb.contentKey, crumb.label) : crumb.label
    }))
  );
  const identityKey = $derived(
    `${data.identity.region}/${data.identity.storyType}/${data.identity.storyId}`
  );
  const navLabels = $derived(readerNavLabels(translate));
  const sourceHref = $derived(
    data.readerStatus === "ok"
      ? getContentSiteSourceHref(data.identity.region, data.storySource ?? undefined)
      : null
  );
  const sourceLabel = $derived(
    data.readerStatus === "ok" && data.storySource ? navLabels.source[data.storySource.kind] : ""
  );
  const live2dHrefFor = (storyId: string): string =>
    readerHref("live2d", data.identity.region, storyType, storyId);
  // The generated type flattens the load's union; the guard keeps the narrowed object.
  const documentReference = $derived(
    data.readerStatus === "ok" && data.storyDocument ? data.storyDocument : undefined
  );
  const neighbors = $derived(data.neighbors ?? undefined);
</script>

<svelte:head>
  <title>{createPageTitle(crumbs.at(-1)?.label, labels.title)}</title>
</svelte:head>

<h1 class="cv-page-header">{labels.title}</h1>
<div class="flex flex-wrap items-center justify-between gap-x-2">
  <StoryBreadcrumbs {crumbs} label={labels.breadcrumb} />
  <StoryReaderActions
    switchHref={readerHref("text", data.identity.region, storyType, data.identity.storyId)}
    switchLabel={navLabels.toText}
    switchIcon="mdi:text-box-outline"
    {sourceHref}
    {sourceLabel}
    externalLabel={navLabels.external}
  />
</div>

{#if documentReference}
  <div class="cv-container-content pb-0">
    <StoryEpisodeNav {neighbors} hrefFor={live2dHrefFor} labels={navLabels.nav} />
  </div>
  <!-- Keyed on the story so client-side navigation starts a fresh player. -->
  {#key identityKey}
    <StoryReaderLive2DContent
      {documentReference}
      labels={live2dLabels(translate)}
      controls={playerControlLabels(translate)}
    />
  {/key}
  <div class="cv-container-content pt-0">
    <StoryEpisodeNav {neighbors} hrefFor={live2dHrefFor} labels={navLabels.nav} />
  </div>
{:else}
  <div class="cv-container-content">
    <div
      class={`cv-alert ${data.readerStatus === "region-unavailable" || data.readerStatus === "unsupported-story" ? "cv-alert--info" : "cv-alert--error"}`}
      role="alert"
    >
      <div class="cv-alert__message">
        {data.readerStatus === "region-unavailable"
          ? states.regionUnavailable
          : data.readerStatus === "unsupported-story"
            ? states.unsupported
            : states.unavailable}
      </div>
    </div>
  </div>
{/if}
