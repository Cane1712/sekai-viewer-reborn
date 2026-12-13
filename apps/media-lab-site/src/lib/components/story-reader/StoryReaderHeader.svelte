<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { StoryRouteIdentity } from "#lib/live2d/story-route.js";
  import type { StoryReaderMode } from "#lib/story/story-reader-mode.js";
  import { focusRing } from "./story-reader-classes";

  /**
   * Shared reader page header: breadcrumb back to the picker, titles, story
   * identity meta, the Text-Only / Live2D mode switch, and the source link.
   */
  interface ModeOption {
    href: string;
    label: string;
    /** Longer explanation, the link's tooltip and accessible description. */
    hint?: string;
  }

  interface Props {
    identity: StoryRouteIdentity;
    /** Id of the page heading, for the hosting section's `aria-labelledby`. */
    titleId: string;
    breadcrumb: {
      label: string;
      rootLabel: string;
      /** Picker list page this story was opened from. */
      href: string;
      storyTypeLabel: string;
    };
    eyebrow?: string;
    title: string;
    /** True when `title` is interface text (a fallback), not a story title from game data. */
    titleIsUiText?: boolean;
    metaLabels: { region: string; storyType: string; storyId: string };
    regionLabel: string;
    storyTypeLabel: string;
    bannerUrl?: string;
    mode: StoryReaderMode;
    modeSwitch: { label: string; text: ModeOption; player: ModeOption };
    /** Optional link to the story's event, card, or character on the content site. */
    sourceHref?: string | null;
    sourceLabel?: string;
    /** Appended to the accessible name of the source link, e.g. "Opens in a new window". */
    externalLinkLabel?: string;
  }

  let {
    identity,
    titleId,
    breadcrumb,
    eyebrow,
    title,
    titleIsUiText = false,
    metaLabels,
    regionLabel,
    storyTypeLabel,
    bannerUrl,
    mode,
    modeSwitch,
    sourceHref,
    sourceLabel,
    externalLinkLabel
  }: Props = $props();

  const showSource = $derived(Boolean(sourceHref && sourceLabel));
  const modes: StoryReaderMode[] = ["text", "player"];
  const metaPill =
    "inline-flex min-h-7 items-center rounded-full border border-(--archive-border-subtle) px-3 text-xs font-bold text-(--archive-text-muted)";
  const modeOption = "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-bold";
</script>

<header class="flex flex-col gap-3">
  <nav aria-label={breadcrumb.label}>
    <ol class="flex flex-wrap items-center gap-x-2 text-sm text-(--archive-text-muted)">
      <li>
        <a
          class={`inline-flex min-h-11 items-center hover:text-primary ${focusRing}`}
          href="/story-reader"
        >
          {breadcrumb.rootLabel}
        </a>
      </li>
      <li aria-hidden="true">/</li>
      <li>
        <a
          class={`inline-flex min-h-11 items-center font-semibold text-(--archive-text-default) hover:text-primary ${focusRing}`}
          href={breadcrumb.href}
        >
          {breadcrumb.storyTypeLabel}
        </a>
      </li>
    </ol>
  </nav>

  <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-6">
    <div class="flex min-w-0 items-start gap-4">
      <!-- Episode banners are small fixed-size bitmaps (e.g. 280x144); they
           stay a thumbnail before the title, always below their natural size. -->
      {#if bannerUrl}
        <img
          src={bannerUrl}
          alt=""
          class="h-auto w-24 shrink-0 rounded-xl border border-(--archive-border-subtle) bg-(--archive-surface-sunken) sm:w-32"
          loading="lazy"
        />
      {/if}
      <div class="flex min-w-0 flex-col gap-2">
        {#if eyebrow}
          <p class="text-xs font-bold tracking-wide text-primary">{eyebrow}</p>
        {/if}
        <h1
          id={titleId}
          class="text-2xl font-bold tracking-tight text-balance text-(--archive-text-strong) [word-break:auto-phrase] sm:text-3xl"
          data-i18n-keep={titleIsUiText ? undefined : ""}
        >
          {title}
        </h1>
        <dl class="flex flex-wrap gap-1.5">
          <div class={metaPill}>
            <dt class="sr-only">{metaLabels.region}</dt>
            <dd>{regionLabel}</dd>
          </div>
          <div class={metaPill}>
            <dt class="sr-only">{metaLabels.storyType}</dt>
            <dd>{storyTypeLabel}</dd>
          </div>
          <div class={metaPill}>
            <dt class="sr-only">{metaLabels.storyId}</dt>
            <dd class="font-mono break-all">{identity.storyId}</dd>
          </div>
        </dl>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2.5 lg:justify-end">
      <div
        role="group"
        aria-label={modeSwitch.label}
        class="inline-flex rounded-xl border border-(--archive-border-subtle) bg-(--archive-surface-sunken) p-1"
      >
        {#each modes as option (option)}
          {@const target = modeSwitch[option]}
          {#if option === mode}
            <span
              class={`${modeOption} bg-(--archive-surface-raised) text-(--archive-text-strong)`}
              aria-current="page"
            >
              {target.label}
            </span>
          {:else}
            <a
              class={`${modeOption} text-(--archive-text-muted) hover:text-(--archive-text-strong) ${focusRing}`}
              href={target.href}
              title={target.hint}
            >
              {target.label}
            </a>
          {/if}
        {/each}
      </div>
      {#if showSource}
        <a
          class={`btn min-h-11 rounded-xl border-(--archive-border-subtle) bg-transparent btn-outline ${focusRing}`}
          href={sourceHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={externalLinkLabel ? `${sourceLabel} (${externalLinkLabel})` : undefined}
        >
          {sourceLabel}
          <Icon icon="mdi:open-in-new" class="size-4" aria-hidden="true" />
        </a>
      {/if}
    </div>
  </div>
</header>
