<script lang="ts">
  import type { I18nTranslator } from "@platform/i18n-runtime";
  import AnnouncementCard from "./AnnouncementCard.svelte";

  type Result =
    | {
        status: "ready";
        items: {
          id: number;
          title: string;
          description: string;
          category: string;
          isPin: boolean;
          createdAt: string | null;
        }[];
      }
    | { status: "unavailable" }
    | { status: "error" };

  let {
    announcements,
    t,
    uiLocale,
    headingId = "home-announcement-title"
  }: {
    announcements: Promise<Result> | Result;
    t: I18nTranslator;
    uiLocale: string;
    headingId?: string;
  } = $props();
</script>

<section aria-labelledby={headingId}>
  <h2 id={headingId} class="cv-page-header">{t("announcement.title")}</h2>
  <div class="max-h-[340px] overflow-auto py-[3%] ps-[3%] pe-[5%]">
    {#await announcements}
      <p class="cv-body1" role="status">{t("gameNewsTable.loading")}</p>
    {:then result}
      {#if result.status === "error"}
        <p class="cv-body1">{t("announcement.fetchError")}</p>
      {:else if result.status === "ready" && result.items.length > 0}
        <ul class="flex flex-col gap-2">
          {#each result.items as announcement (announcement.id)}
            <li>
              <AnnouncementCard {announcement} {t} {uiLocale} compact headingLevel={3} />
            </li>
          {/each}
        </ul>
      {:else}
        <p class="cv-body1">{t("announcement.noEntry")}</p>
      {/if}
    {:catch}
      <p class="cv-body1">{t("announcement.fetchError")}</p>
    {/await}
  </div>
</section>
