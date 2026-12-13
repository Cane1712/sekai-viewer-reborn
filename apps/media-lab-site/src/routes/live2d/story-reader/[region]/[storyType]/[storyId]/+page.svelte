<script lang="ts">
  import Icon from "@iconify/svelte";
  import StoryEpisodeNav from "#lib/components/story-reader/StoryEpisodeNav.svelte";
  import StoryReaderHeader from "#lib/components/story-reader/StoryReaderHeader.svelte";
  import StoryPlayerHost from "#lib/components/story-reader/StoryPlayerHost.svelte";
  import { getContentSiteSourceHref } from "#lib/content-site.js";
  import { createI18nTranslator } from "#lib/i18n/runtime.js";
  import type { StoryRouteStoryType } from "#lib/live2d/story-route.js";
  import {
    alertClass,
    neutralAlertClass
  } from "#lib/components/story-reader/story-reader-classes.js";
  import { readerBackPath } from "#lib/story/story-picker.js";
  import {
    readerCrumbStoryType,
    readerHeading,
    storyReaderHref
  } from "#lib/story/story-reader-header.js";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const translate = $derived(createI18nTranslator(data.uiLocale, data.i18nMessages));
  const sourceHref = $derived(getContentSiteSourceHref(data.identity.region, data.storySource));
  const sourceLabels = $derived({
    event: translate("shared.action.viewEvent"),
    card: translate("storyReader.source.card"),
    character: translate("storyReader.source.character")
  });

  const identityKey = $derived(
    `${data.identity.region}/${data.identity.storyType}/${data.identity.storyId}`
  );
  // Reload remounts the host for the current story only: the count is scoped
  // to the identity it was requested on, so navigating to another story starts
  // from "Click to load" again instead of inheriting auto-start.
  let reloadRequest = $state({ identity: "", count: 0 });
  const reloadCount = $derived(reloadRequest.identity === identityKey ? reloadRequest.count : 0);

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
      modeTitle: translate("storyReader.player.title"),
      kicker: translate("storyReader.player.kicker")
    })
  );
  const playerReady = $derived(data.readerStatus === "ok");
  // Generated PageData types flatten the load union into optional fields;
  // gate playback data behind an explicit runtime guard so Svelte 5 keeps
  // the narrowed object.
  const player = $derived(
    playerReady && data.storyDocument ? { documentReference: data.storyDocument } : null
  );
</script>

<svelte:head>
  <title>
    {createPageTitle(
      subtitle ?? translate("storyReader.player.title"),
      storyTypeLabels[data.identity.storyType]
    )}
  </title>
</svelte:head>

<section aria-labelledby="story-reader-player-title" class="flex flex-col gap-6">
  <StoryReaderHeader
    identity={data.identity}
    titleId="story-reader-player-title"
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
    mode="player"
    modeSwitch={{
      label: translate("storyReader.modeSwitch.label"),
      text: {
        href: storyReaderHref("text", data.identity, data.identity.storyId),
        label: translate("storyReader.modes.textOnly.title"),
        hint: translate("storyReader.player.switchToTextOnlyHint")
      },
      player: {
        href: storyReaderHref("player", data.identity, data.identity.storyId),
        label: translate("storyReader.modes.live2dPlayer.title")
      }
    }}
    {sourceHref}
    sourceLabel={data.storySource ? sourceLabels[data.storySource.kind] : undefined}
    externalLinkLabel={translate("shared.shell.opensInNewWindow")}
  />

  {#if player}
    <!-- The host only builds its player on mount; key it on story identity so
         client-side navigation between stories or regions tears the old player
         down and starts a fresh one. -->
    {#key `${identityKey}#${reloadCount}`}
      <StoryPlayerHost
        documentReference={player.documentReference}
        autoStart={reloadCount > 0}
        onReload={() => {
          reloadRequest = { identity: identityKey, count: reloadCount + 1 };
        }}
        labels={{
          tapToLoad: translate("storyReader.player.hint.tapToLoad"),
          tapToPlay: translate("storyReader.player.hint.tapToPlay"),
          restart: translate("storyReader.player.controls.restart"),
          previous: translate("storyReader.player.controls.previous"),
          next: translate("storyReader.player.controls.next"),
          autoplay: translate("storyReader.player.controls.autoplay"),
          fullscreen: translate("storyReader.player.controls.fullscreen"),
          textLog: translate("storyReader.player.controls.textLog"),
          textLogClose: translate("storyReader.player.controls.textLogClose"),
          textLogEmpty: translate("storyReader.player.controls.textLogEmpty"),
          hideInterface: translate("storyReader.player.controls.hideInterface"),
          showInterface: translate("storyReader.player.controls.showInterface"),
          rotateToPlay: translate("storyReader.player.hint.rotateToPlay"),
          tapToContinue: translate("storyReader.player.hint.tapToContinue"),
          textAnimation: translate("storyReader.player.controls.textAnimation"),
          voiceVolume: translate("storyReader.player.controls.voiceVolume"),
          bgmVolume: translate("storyReader.player.controls.bgmVolume"),
          seVolume: translate("storyReader.player.controls.seVolume"),
          loading: translate("storyReader.player.loading.label"),
          loadFailed: translate("storyReader.player.loading.failed"),
          loadFailedMediaMissing: translate("storyReader.player.loading.mediaMissing"),
          retry: translate("shared.action.retry"),
          reload: translate("storyReader.player.controls.reload"),
          statusPlaying: translate("storyReader.player.status.playing"),
          statusFinished: translate("storyReader.player.status.finished"),
          cancel: translate("storyReader.modeDialog.cancel"),
          warnings: translate("storyReader.player.warnings"),
          volume: translate("storyReader.player.volume"),
          playback: translate("storyReader.player.playback"),
          phaseAssets: translate("storyReader.player.loading.phase.assets"),
          phaseModels: translate("storyReader.player.loading.phase.models"),
          phaseModelFiles: translate("storyReader.player.loading.phase.modelFiles"),
          phaseMotions: translate("storyReader.player.loading.phase.motions"),
          phaseStage: translate("storyReader.player.loading.phase.stage")
        }}
      />
    {/key}
    {#if data.neighbors && (data.neighbors.previous || data.neighbors.next)}
      <StoryEpisodeNav
        neighbors={data.neighbors}
        variant="cards"
        hrefFor={(storyId) => storyReaderHref("player", data.identity, storyId)}
        labels={{
          nav: translate("storyReader.player.nav.label"),
          previous: translate("storyReader.player.nav.previous"),
          next: translate("storyReader.player.nav.next")
        }}
      />
    {/if}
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
  {:else if data.readerStatus === "unsupported-story"}
    <div class={neutralAlertClass} role="status">
      <Icon icon="mdi:progress-wrench" class="size-5 shrink-0" aria-hidden="true" />
      <span>{translate("storyReader.state.unsupported")}</span>
    </div>
  {/if}
</section>
