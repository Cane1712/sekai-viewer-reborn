<script lang="ts">
  import { PUBLIC_PATREON_URL, PUBLIC_KOFI_URL } from "$app/env/public";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import {
    createI18nTranslator,
    getLocalI18nMessages,
    resolveStreamingMessages
  } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { getKofiSupportUrl, getPatreonSupportUrl } from "#lib/support-provider-url.js";
  import type { PageData } from "./$types";

  const SUPPORT_I18N_NAMESPACES = ["common", "home", "error"] as const;

  let { data }: { data: PageData } = $props();

  const messages = $derived({
    ...getLocalI18nMessages(SUPPORT_I18N_NAMESPACES),
    ...resolveStreamingMessages(data.i18nMessages, SUPPORT_I18N_NAMESPACES)
  });
  const t = $derived(createI18nTranslator(data.uiLocale, messages));
  const pageTitle = $derived(t("support.title"));
  const opensInNewWindow = $derived(t("shared.shell.opensInNewWindow", "Opens in a new window"));
  const patreonUrl = getPatreonSupportUrl(PUBLIC_PATREON_URL);
  const kofiUrl = getKofiSupportUrl(PUBLIC_KOFI_URL);
</script>

<svelte:head>
  <title>{createPageTitle(pageTitle)}</title>
</svelte:head>

<!-- One external link row: icon tile, label with an optional description, and the new-window icon. -->
{#snippet linkRow(href: string, icon: string, label: string, description?: string)}
  <li>
    <a
      class="grid min-h-11 grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-3 outline-none transition-[background-color] duration-180 ease-out focus-visible:ring-2 focus-visible:ring-(--archive-focus-ring) focus-visible:ring-inset motion-reduce:transition-none [@media(hover:hover)]:hover:bg-primary/5"
      {href}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span
        class="content-card-inset grid size-9 place-items-center rounded-lg text-(--archive-text-strong)"
      >
        <Icon {icon} class="size-5" aria-hidden="true" />
      </span>
      <span class="flex min-w-0 flex-col">
        <span class="font-semibold text-(--archive-text-strong)">{label}</span>
        {#if description}
          <span class="text-xs text-(--archive-text-muted)">{description}</span>
        {/if}
        <span class="sr-only">({opensInNewWindow})</span>
      </span>
      <Icon icon="mdi:open-in-new" class="size-4 text-(--archive-text-muted)" aria-hidden="true" />
    </a>
  </li>
{/snippet}

<section class="content-page-shell gap-4 pb-6" aria-labelledby="support-title">
  <PageHeader
    breadcrumbs={[{ label: t("shared.shell.home"), href: resolve("/") }, { label: pageTitle }]}
  />

  <div class="flex flex-col gap-2">
    <h1 id="support-title" class="text-2xl font-bold text-(--archive-text-strong)">
      {pageTitle}
    </h1>
    <p class="max-w-prose leading-7 text-(--archive-text-muted)">
      {t("support.description")}
    </p>
  </div>

  <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
    <section
      aria-labelledby="support-donations-title"
      class="content-card-shell flex flex-col gap-3 rounded-2xl border p-3 sm:p-4"
    >
      <h2
        id="support-donations-title"
        class="px-2 pt-1 text-base font-semibold text-(--archive-text-strong)"
      >
        {t("support.donations")}
      </h2>
      {#if patreonUrl || kofiUrl}
        <ul class="flex flex-col divide-y divide-(--archive-border-subtle)">
          {#if patreonUrl}
            {@render linkRow(patreonUrl, "mdi:patreon", "Patreon")}
          {/if}
          {#if kofiUrl}
            {@render linkRow(kofiUrl, "mdi:coffee", "Ko-fi")}
          {/if}
        </ul>
      {:else}
        <div
          role="status"
          class="content-card-inset flex flex-col gap-1 border-dashed px-4 py-6 text-center"
        >
          <p class="text-sm text-(--archive-text-default)">{t("support.empty")}</p>
          <p class="text-xs text-(--archive-text-muted)">
            {t("support.emptyHint", "They will appear here when they become available.")}
          </p>
        </div>
      {/if}
    </section>

    <section
      aria-labelledby="support-other-ways-title"
      class="content-card-shell flex flex-col gap-3 rounded-2xl border p-3 sm:p-4"
    >
      <h2
        id="support-other-ways-title"
        class="px-2 pt-1 text-base font-semibold text-(--archive-text-strong)"
      >
        {t("support.otherWays")}
      </h2>
      <ul class="flex flex-col divide-y divide-(--archive-border-subtle)">
        {@render linkRow(
          "https://twitter.com/SekaiViewer",
          "mdi:twitter",
          t("support.followX"),
          t("support.followXDescription", "Get updates and announcements")
        )}
        {@render linkRow(
          "https://github.com/Sekai-World/sekai-viewer-reborn",
          "mdi:github",
          t("support.contributeCode"),
          t("support.contributeCodeDescription", "Report issues or suggest changes")
        )}
      </ul>
    </section>
  </div>
</section>
