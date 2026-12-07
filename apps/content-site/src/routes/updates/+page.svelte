<script lang="ts">
  import { resolve } from "$app/paths";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import {
    createI18nTranslator,
    getLocalI18nMessages,
    resolveStreamingMessages
  } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { resolveSiteVersion, siteUpdates } from "#lib/site-updates.js";
  import { formatSiteVersionLabel } from "#lib/site-version-label.js";
  import type { PageData } from "./$types";

  const UPDATES_I18N_NAMESPACES = ["common", "error"] as const;

  let { data }: { data: PageData } = $props();

  const messages = $derived({
    ...getLocalI18nMessages(UPDATES_I18N_NAMESPACES),
    ...resolveStreamingMessages(data.i18nMessages, UPDATES_I18N_NAMESPACES)
  });
  const t = $derived(createI18nTranslator(data.uiLocale, messages));
  const pageTitle = $derived(t("updates.title"));
  // The same version the layout's update notice uses, so "Current" marks the notes of this build.
  const currentVersion = $derived(resolveSiteVersion(data.siteVersion));
  const currentVersionLabel = $derived(
    formatSiteVersionLabel(t("updates.currentVersion", "Current version {version}"), currentVersion)
  );
</script>

<svelte:head>
  <title>{createPageTitle(pageTitle)}</title>
</svelte:head>

<section class="content-page-shell gap-4 pb-6" aria-labelledby="updates-title">
  <PageHeader
    breadcrumbs={[{ label: t("shared.shell.home"), href: resolve("/") }, { label: pageTitle }]}
  />

  <div class="flex flex-col gap-1">
    <h1 id="updates-title" class="text-2xl font-bold text-(--archive-text-strong)">
      {pageTitle}
    </h1>
    <p class="text-sm text-(--archive-text-muted)">{currentVersionLabel}</p>
  </div>

  <!-- A timeline: the version on the start side of a line from md, stacked above its notes below md. -->
  <ol class="flex max-w-4xl flex-col" aria-labelledby="updates-title">
    {#each siteUpdates as update, index (update.version)}
      <li>
        <article
          aria-labelledby={`site-update-title-${index}`}
          class="grid min-w-0 md:grid-cols-[9rem_minmax(0,1fr)] md:gap-x-6"
        >
          <p class="pt-5 break-all md:pb-5 md:text-end">
            <span class="sr-only">{t("updates.versionLabel")}</span>
            <span class="text-lg font-bold text-(--archive-text-strong) tabular-nums"
              >{update.version}</span
            >
          </p>
          <div
            class="relative flex min-w-0 flex-col gap-2 pt-2 pb-5 md:border-s md:border-(--archive-border-subtle) md:ps-6 md:pt-5"
          >
            <span
              class="absolute -inset-s-1.5 top-7 hidden size-2.5 rounded-full bg-primary ring-4 ring-(--archive-surface-canvas) md:block"
              aria-hidden="true"
            ></span>
            <h2
              id={`site-update-title-${index}`}
              class="text-lg font-semibold text-(--archive-text-strong)"
            >
              {t(update.titleKey)}
              {#if update.version === currentVersion}
                <span class="badge badge-sm badge-soft badge-primary ms-2 align-middle font-bold"
                  >{t("updates.current", "Current")}</span
                >
              {/if}
            </h2>
            <p class="leading-7 text-(--archive-text-muted)">{t(update.summaryKey)}</p>
            {#if update.changeKeys.length > 0}
              <ul class="list-disc space-y-1 ps-5 text-(--archive-text-default)">
                {#each update.changeKeys as changeKey (changeKey)}
                  <li class="leading-7">{t(changeKey)}</li>
                {/each}
              </ul>
            {/if}
          </div>
        </article>
      </li>
    {/each}
  </ol>
</section>
