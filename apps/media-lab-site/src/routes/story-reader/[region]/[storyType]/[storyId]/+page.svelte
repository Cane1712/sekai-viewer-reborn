<script lang="ts">
  import { PlaceholderImage } from "@platform/ui-shell";
  import Icon from "@iconify/svelte";
  import StoryEpisodeNav from "#lib/components/story-reader/StoryEpisodeNav.svelte";
  import StoryReaderHeader from "#lib/components/story-reader/StoryReaderHeader.svelte";
  import StoryTextRows from "#lib/components/story-reader/StoryTextRows.svelte";
  import {
    alertClass,
    neutralAlertClass,
    panelClass,
    panelHeadingClass
  } from "#lib/components/story-reader/story-reader-classes.js";
  import { getContentSiteSourceHref } from "#lib/content-site.js";
  import { createI18nTranslator } from "#lib/i18n/runtime.js";
  import type { StoryRouteStoryType } from "#lib/live2d/story-route.js";
  import { localCharacterAvatarUrl } from "#lib/story/character-avatar.js";
  import { uniqueCastByName } from "#lib/story/scenario-rows.js";
  import { readerBackPath } from "#lib/story/story-picker.js";
  import {
    readerCrumbStoryType,
    readerHeading,
    storyReaderHref
  } from "#lib/story/story-reader-header.js";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const translate = $derived(createI18nTranslator(data.uiLocale, data.i18nMessages));
  const sourceHref = $derived(getContentSiteSourceHref(data.identity.region, data.storySource));
  const sourceLabels = $derived({
    event: translate("shared.action.viewEvent"),
    card: translate("storyReader.source.card"),
    character: translate("storyReader.source.character")
  });

  const storyTypeLabels = $derived({
    unit: translate("storyReader.storyType.unit"),
    event: translate("storyReader.storyType.event"),
    character: translate("storyReader.storyType.character"),
    card: translate("storyReader.storyType.card"),
    "area-talk": translate("storyReader.storyType.area-talk"),
    special: translate("storyReader.storyType.special"),
    profile: translate("storyReader.storyType.profile")
  }) satisfies Record<StoryRouteStoryType, string>;

  const subtitle = $derived(
    [data.story?.chapterTitle, data.story?.episodeTitle]
      .filter((part) => part && part.length > 0)
      .join(" · ") || undefined
  );
  const heading = $derived(
    readerHeading({
      chapterTitle: data.story?.chapterTitle,
      episodeTitle: data.story?.episodeTitle,
      modeTitle: translate("storyReader.textOnly.title")
    })
  );
  const readerReady = $derived(data.readerStatus === "ok");
  const castMembers = $derived(uniqueCastByName(data.cast ?? []));
  const neighbors = $derived(
    data.neighbors && (data.neighbors.previous || data.neighbors.next) ? data.neighbors : null
  );
</script>

<svelte:head>
  <title>
    {createPageTitle(
      subtitle ?? translate("storyReader.textOnly.title"),
      storyTypeLabels[data.identity.storyType]
    )}
  </title>
</svelte:head>

<section aria-labelledby="story-reader-text-title" class="flex flex-col gap-6">
  <StoryReaderHeader
    identity={data.identity}
    titleId="story-reader-text-title"
    titleIsUiText={!(data.story?.chapterTitle || data.story?.episodeTitle)}
    breadcrumb={{
      label: translate("storyReader.breadcrumb.label"),
      rootLabel: translate("shared.shell.storyReader"),
      href: readerBackPath(data.identity.storyType),
      storyTypeLabel: storyTypeLabels[readerCrumbStoryType(data.identity.storyType)]
    }}
    eyebrow={heading.eyebrow}
    title={heading.heading}
    metaLabels={{
      region: translate("shared.game.region"),
      storyType: translate("storyReader.meta.storyType"),
      storyId: translate("storyReader.meta.storyId")
    }}
    regionLabel={translate(`region.${data.identity.region}`)}
    storyTypeLabel={storyTypeLabels[data.identity.storyType]}
    bannerUrl={data.story?.bannerUrl}
    mode="text"
    modeSwitch={{
      label: translate("storyReader.modeSwitch.label"),
      text: {
        href: storyReaderHref("text", data.identity, data.identity.storyId),
        label: translate("storyReader.modes.textOnly.title")
      },
      player: {
        href: storyReaderHref("player", data.identity, data.identity.storyId),
        label: translate("storyReader.modes.live2dPlayer.title"),
        hint: translate("storyReader.textOnly.switchToPlayerHint")
      }
    }}
    {sourceHref}
    sourceLabel={data.storySource ? sourceLabels[data.storySource.kind] : undefined}
    externalLinkLabel={translate("shared.shell.opensInNewWindow")}
  />

  {#if readerReady}
    <!-- DOM order is the phone reading order: cast, text, episodes. From
         `lg` the cast and episodes panels form a side column beside the text;
         the second row takes the remaining height so the episodes panel stays
         in view (sticky) once the cast has scrolled past. -->
    <div
      class="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_16rem] lg:grid-rows-[auto_minmax(0,1fr)] lg:items-start lg:gap-x-6 lg:gap-y-3"
    >
      {#if castMembers.length > 0}
        <section
          aria-labelledby="story-reader-cast-title"
          class={`${panelClass} p-4 lg:col-start-2 lg:row-start-1`}
        >
          <h2 id="story-reader-cast-title" class={`${panelHeadingClass} mb-3`}>
            {translate("storyReader.textOnly.cast")}
          </h2>
          <ul class="flex flex-wrap gap-x-4 gap-y-2 lg:flex-col">
            {#each castMembers as member (member.name)}
              {@const avatarUrl = member.characterId
                ? localCharacterAvatarUrl(member.characterId)
                : null}
              <li
                class="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-(--archive-text-strong)"
              >
                <span
                  class="relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-(--archive-surface-sunken) text-(--archive-text-muted)"
                  aria-hidden="true"
                >
                  {#if avatarUrl}
                    <PlaceholderImage
                      placeholder="parent"
                      src={avatarUrl}
                      alt=""
                      loading="lazy"
                      class="size-full object-cover object-top"
                    />
                  {:else}
                    <Icon icon="mdi:account" class="size-4" />
                  {/if}
                </span>
                <span class="truncate">{member.name}</span>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      <div class="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <div class="max-w-190">
          <StoryTextRows
            rows={data.rows ?? []}
            labels={{
              voicePlay: translate("shared.action.playVoice"),
              voiceStop: translate("storyReader.textOnly.voice.stop"),
              voiceUnavailable: translate("shared.status.voiceUnavailable"),
              backgroundLabel: translate("storyReader.textOnly.row.background"),
              showBackground: translate("storyReader.textOnly.row.showBackground"),
              bgmLabel: translate("storyReader.textOnly.row.bgm"),
              seLabel: translate("storyReader.textOnly.row.se"),
              seStopLabel: translate("storyReader.textOnly.row.seStop"),
              fullscreenLabel: translate("storyReader.textOnly.row.fullscreen"),
              movieLabel: translate("storyReader.textOnly.row.movie"),
              previewClose: translate("shared.action.close"),
              previewDownload: translate("storyReader.textOnly.preview.download"),
              previewOpenInNewWindow: translate("storyReader.textOnly.preview.openInNewWindow"),
              audioPlay: translate("shared.action.play"),
              audioPause: translate("shared.action.pause"),
              audioDownload: translate("storyReader.textOnly.audio.download"),
              audioDownloadClose: translate("storyReader.textOnly.audio.downloadClose"),
              audioVolume: translate("storyReader.textOnly.audio.volume"),
              audioSeek: translate("storyReader.textOnly.audio.seek"),
              audioUnavailable: translate("storyReader.textOnly.audio.unavailable"),
              audioDownloadPreparing: translate(
                "storyReader.textOnly.audio.downloadProgress.preparing"
              ),
              audioDownloadFetchingAudio: translate(
                "storyReader.textOnly.audio.downloadProgress.fetchingAudio"
              ),
              audioDownloadFetchingCover: translate(
                "storyReader.textOnly.audio.downloadProgress.fetchingCover"
              ),
              audioDownloadWritingMetadata: translate(
                "storyReader.textOnly.audio.downloadProgress.writingMetadata"
              ),
              audioDownloadFinalizing: translate(
                "storyReader.textOnly.audio.downloadProgress.finalizing"
              ),
              audioDownloadReady: translate("storyReader.textOnly.audio.downloadProgress.ready"),
              audioDownloadFailed: translate("shared.status.downloadFailed"),
              audioDownloadCancelled: translate("shared.status.downloadCancelled")
            }}
          />
        </div>
      </div>

      {#if neighbors}
        <section
          aria-labelledby="story-reader-episodes-title"
          class={`${panelClass} p-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-2`}
        >
          <h2 id="story-reader-episodes-title" class={`${panelHeadingClass} mb-3`}>
            {translate("storyReader.textOnly.episodes")}
          </h2>
          <StoryEpisodeNav
            {neighbors}
            variant="panel"
            hrefFor={(storyId) => storyReaderHref("text", data.identity, storyId)}
            labels={{
              nav: translate("storyReader.player.nav.label"),
              previous: translate("storyReader.player.nav.previous"),
              next: translate("storyReader.player.nav.next")
            }}
          />
        </section>
      {/if}
    </div>
  {:else if data.readerStatus === "region-unavailable"}
    <div class={neutralAlertClass} role="status">
      <Icon icon="mdi:alert-circle-outline" class="size-5 shrink-0" aria-hidden="true" />
      <span>{translate("storyReader.state.regionUnavailable")}</span>
    </div>
  {:else if data.readerStatus === "unavailable"}
    <div class={`${alertClass} alert-warning`} role="alert">
      <Icon icon="mdi:alert-circle-outline" class="size-5 shrink-0" aria-hidden="true" />
      <span>{translate("storyReader.state.unavailable")}</span>
    </div>
  {:else if data.readerStatus === "scenario-error"}
    <div class={`${alertClass} alert-error`} role="alert">
      <Icon icon="mdi:alert-circle-outline" class="size-5 shrink-0" aria-hidden="true" />
      <span>{translate("storyReader.state.scenarioError")}</span>
    </div>
  {:else if data.readerStatus === "unsupported-story"}
    <div class={neutralAlertClass} role="status">
      <Icon icon="mdi:progress-wrench" class="size-5 shrink-0" aria-hidden="true" />
      <span>{translate("storyReader.state.unsupported")}</span>
    </div>
  {/if}
</section>
