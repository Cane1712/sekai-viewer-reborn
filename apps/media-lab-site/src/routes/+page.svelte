<script lang="ts">
  import { PUBLIC_SUPPORT_PAGE_URL } from "$app/env/public";
  import Icon from "@iconify/svelte";
  import { createI18nTranslator } from "#lib/i18n/runtime.js";
  import { pickerStoryTypes } from "#lib/story/story-picker.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const supportPageUrl = PUBLIC_SUPPORT_PAGE_URL?.trim();
  const translate = $derived(createI18nTranslator(data.uiLocale, data.i18nMessages));

  const focusRing =
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  const panelClass =
    "flex min-w-0 flex-col gap-3 rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default) p-5 sm:p-6";
</script>

<svelte:head>
  <title>{translate("shell.title")}</title>
</svelte:head>

<section aria-labelledby="home-title" class="flex min-w-0 flex-col gap-4">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="min-w-0">
      <h1 id="home-title" class="text-3xl font-bold tracking-tight text-(--archive-text-strong)">
        {translate("home.title")}
      </h1>
      <p class="mt-1 text-sm text-(--archive-text-muted)">{translate("home.tagline")}</p>
    </div>
    {#if supportPageUrl}
      <a class={`btn btn-ghost min-h-11 ${focusRing}`} href={supportPageUrl}>
        {translate("shared.action.supportProject")}
      </a>
    {/if}
  </header>

  <div class="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
    <article aria-labelledby="home-story-reader-title" class={`${panelClass} lg:row-span-2`}>
      <span class="badge badge-soft badge-primary self-start">
        {translate("home.tracks.storyReader.badge")}
      </span>
      <h2 id="home-story-reader-title" class="text-xl font-bold text-(--archive-text-strong)">
        {translate("shared.shell.storyReader")}
      </h2>
      <p class="max-w-prose text-sm/6 text-(--archive-text-muted)">
        {translate("home.tracks.storyReader.description")}
      </p>
      <ul class="mt-2 grid grid-cols-2 gap-2" role="list">
        {#each pickerStoryTypes as type (type)}
          <li class="min-w-0">
            <a
              class={`group flex min-h-11 items-center gap-2 rounded-xl bg-(--archive-surface-sunken) px-3 py-2 text-sm font-semibold text-(--archive-text-default) transition-colors duration-150 hover:text-primary motion-reduce:transition-none ${focusRing}`}
              href={`/story-reader/${type}`}
            >
              <span class="min-w-0 flex-1">{translate(`storyReader.storyType.${type}`)}</span>
              <Icon
                icon="mdi:arrow-right"
                class="size-4 shrink-0 text-(--archive-text-muted) group-hover:text-primary rtl:-scale-x-100"
                aria-hidden="true"
              />
            </a>
          </li>
        {/each}
      </ul>
    </article>

    {@render studio(
      "home-live2d-title",
      "/live2d",
      translate("home.tracks.live2d.title"),
      translate("home.tracks.live2d.description"),
      translate("home.tracks.live2d.action")
    )}
    {@render studio(
      "home-chibi-title",
      "/chibi",
      translate("home.tracks.chibi.title"),
      translate("home.tracks.chibi.description"),
      translate("home.tracks.chibi.action")
    )}
  </div>

  <section
    aria-labelledby="home-asset-lab-title"
    class="flex flex-col gap-2 rounded-2xl border border-dashed border-(--archive-border-default) px-5 py-4 text-sm text-(--archive-text-muted) sm:flex-row sm:items-center sm:gap-3"
  >
    <span class="badge badge-ghost shrink-0 self-start sm:self-auto">
      {translate("home.tracks.assetViewer.badge")}
    </span>
    <h2 id="home-asset-lab-title" class="shrink-0 font-semibold text-(--archive-text-strong)">
      {translate("home.tracks.assetViewer.title")}
    </h2>
    <p>{translate("home.tracks.assetViewer.description")}</p>
  </section>
</section>

{#snippet studio(
  headingId: string,
  href: string,
  title: string,
  description: string,
  action: string
)}
  <article aria-labelledby={headingId} class={panelClass}>
    <h2 id={headingId} class="text-xl font-bold text-(--archive-text-strong)">{title}</h2>
    <p class="max-w-prose text-sm/6 text-(--archive-text-muted)">{description}</p>
    <a
      class={`mt-auto inline-flex min-h-11 items-center gap-1 self-start font-semibold text-primary hover:underline ${focusRing}`}
      {href}
    >
      {action}
      <Icon icon="mdi:arrow-right" class="size-4 rtl:-scale-x-100" aria-hidden="true" />
    </a>
  </article>
{/snippet}
