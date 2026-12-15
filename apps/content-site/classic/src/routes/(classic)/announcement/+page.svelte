<!-- The server renders the English list; once the visitor's language is known the page shows
     that language's list. -->
<script lang="ts">
  import "#classic/icons/routes/announcement.js";
  import { resolve } from "$app/paths";
  import { Pagination } from "@platform/ui-classic";
  import { createPageTitle } from "#lib/page-title.js";
  import AnnouncementCard from "#classic/components/home/AnnouncementCard.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { AnnouncementListResult } from "#classic/server/announcements.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);

  const listHref = resolve("/(classic)/announcement");
  const dataHref = resolve("/(classic)/announcement/data");

  // The visitor's language's list, when it differs from the English the server rendered.
  let localized = $state<{ key: string; result: AnnouncementListResult } | null>(null);
  const localeKey = $derived(`${text.locale}:${data.page}`);
  $effect(() => {
    const locale = text.locale;
    const page = data.page;
    const key = localeKey;
    if (locale === "en") return;
    let active = true;
    const query = new URLSearchParams({ locale, page: String(page) });
    void fetch(`${dataHref}?${query.toString()}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { announcements?: AnnouncementListResult } | null) => {
        // A failed request keeps the English list.
        if (active && body?.announcements?.status === "ready") {
          localized = { key, result: body.announcements };
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  });

  const result = $derived(
    text.locale !== "en" && localized?.key === localeKey ? localized.result : data.announcements
  );
  const pageCount = $derived(
    result.status === "ready" ? Math.max(1, Math.ceil(result.total / data.pageSize)) : 1
  );
</script>

<svelte:head>
  <title>{createPageTitle(t("announcement.title"))}</title>
</svelte:head>

<h1 class="cv-page-header">{t("announcement.title")}</h1>
<div class="cv-container-content">
  {#if result.status === "error"}
    <p class="cv-body1" role="status">{t("announcement.fetchError")}</p>
  {:else if result.status === "ready" && result.items.length > 0}
    <ul class="grid grid-cols-1 gap-2">
      {#each result.items as announcement (announcement.id)}
        <li>
          <AnnouncementCard {announcement} {t} uiLocale={text.locale} />
        </li>
      {/each}
    </ul>
    {#if pageCount > 1}
      <nav class="mt-4 flex justify-center" aria-label={t("announcement.pagination")}>
        <Pagination
          count={pageCount}
          page={Math.min(data.page, pageCount)}
          hrefFor={(page) => (page === 1 ? listHref : `${listHref}?page=${page}`)}
        />
      </nav>
    {/if}
  {:else}
    <p class="cv-body1" role="status">{t("announcement.noEntry")}</p>
  {/if}
</div>
