<!-- The page renders its reader as `children` when the story is ready. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import StoryReaderHeader from "#media-lab/lib/components/story-reader/StoryReaderHeader.svelte";
  import { getStorySourceHref } from "#classic/site-links.js";
  import type {
    StoryRouteIdentity,
    StoryRouteStoryType
  } from "#media-lab/lib/live2d/story-route.js";
  import type { StorySource } from "#media-lab/lib/story/story-identity.js";
  import { readerCrumbStoryType, readerHeading } from "#media-lab/lib/story/story-reader-header.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { createPageTitle } from "#classic/page-title.js";
  import {
    classicPickerHref,
    classicReaderHref,
    type ReaderMode
  } from "#classic/story/reader-href.js";

  type Props = {
    mode: ReaderMode;
    identity: StoryRouteIdentity;
    story?: { chapterTitle?: string; episodeTitle?: string; bannerUrl?: string };
    storySource?: StorySource;
    readerStatus: string;
    titleId: string;
    children: Snippet;
  };

  let { mode, identity, story, storySource, readerStatus, titleId, children }: Props = $props();

  const text = getClassicText();
  const t = $derived(text.t);

  const storyTypeLabels = $derived({
    unit: t("storyReader.storyType.unit"),
    event: t("storyReader.storyType.event"),
    character: t("storyReader.storyType.character"),
    card: t("storyReader.storyType.card"),
    "area-talk": t("storyReader.storyType.area-talk"),
    special: t("storyReader.storyType.special"),
    profile: t("storyReader.storyType.profile")
  }) satisfies Record<StoryRouteStoryType, string>;

  const modeTitle = $derived(
    mode === "player" ? t("storyReader.player.title") : t("storyReader.textOnly.title")
  );
  const subtitle = $derived(
    [story?.chapterTitle, story?.episodeTitle]
      .filter((part) => part && part.length > 0)
      .join(" · ") || undefined
  );
  const heading = $derived(
    readerHeading({
      chapterTitle: story?.chapterTitle,
      episodeTitle: story?.episodeTitle,
      modeTitle,
      ...(mode === "player" ? { kicker: t("storyReader.player.kicker") } : {})
    })
  );
  const sourceHref = $derived(getStorySourceHref(identity.region, storySource));
  const sourceLabels = $derived({
    event: t("shared.action.viewEvent"),
    card: t("storyReader.source.card"),
    character: t("storyReader.source.character")
  });
</script>

<svelte:head>
  <title>{createPageTitle(subtitle ?? modeTitle, storyTypeLabels[identity.storyType])}</title>
</svelte:head>

<div class="cv-container-content flex flex-col gap-6">
  <StoryReaderHeader
    {identity}
    {titleId}
    titleIsUiText={!(story?.chapterTitle || story?.episodeTitle)}
    breadcrumb={{
      label: t("storyReader.breadcrumb.label"),
      rootLabel: t("shared.shell.storyReader"),
      href: classicPickerHref(identity.storyType),
      storyTypeLabel: storyTypeLabels[readerCrumbStoryType(identity.storyType)]
    }}
    eyebrow={heading.eyebrow}
    title={heading.heading}
    metaLabels={{
      region: t("shared.game.region"),
      storyType: t("storyReader.meta.storyType"),
      storyId: t("storyReader.meta.storyId")
    }}
    regionLabel={t(`region.${identity.region}`)}
    storyTypeLabel={storyTypeLabels[identity.storyType]}
    bannerUrl={story?.bannerUrl}
    {mode}
    modeSwitch={{
      label: t("storyReader.modeSwitch.label"),
      text: {
        href: classicReaderHref("text", identity, identity.storyId),
        label: t("storyReader.modes.textOnly.title"),
        ...(mode === "player" ? { hint: t("storyReader.player.switchToTextOnlyHint") } : {})
      },
      player: {
        href: classicReaderHref("player", identity, identity.storyId),
        label: t("storyReader.modes.live2dPlayer.title"),
        ...(mode === "text" ? { hint: t("storyReader.textOnly.switchToPlayerHint") } : {})
      }
    }}
    {sourceHref}
    sourceLabel={storySource ? sourceLabels[storySource.kind] : undefined}
    externalLinkLabel={t("shared.shell.opensInNewWindow")}
  />

  {#if readerStatus === "ok"}
    {@render children()}
  {:else if readerStatus === "region-unavailable"}
    <div class="cv-alert cv-alert--info" role="status">
      <div>{t("storyReader.state.regionUnavailable")}</div>
    </div>
  {:else if readerStatus === "unavailable"}
    <div class="cv-alert cv-alert--warning" role="alert">
      <div>{t("storyReader.state.unavailable")}</div>
    </div>
  {:else if readerStatus === "scenario-error"}
    <div class="cv-alert cv-alert--error" role="alert">
      <div>{t("storyReader.state.scenarioError")}</div>
    </div>
  {:else if readerStatus === "unsupported-story"}
    <div class="cv-alert cv-alert--info" role="status">
      <div>{t("storyReader.state.unsupported")}</div>
    </div>
  {/if}
</div>
