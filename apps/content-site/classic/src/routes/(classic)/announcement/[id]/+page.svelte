<!-- The Markdown body is parsed on the server into a tree and rendered as Svelte elements;
     nothing in it is injected as HTML. -->
<script lang="ts">
  import "#classic/icons/routes/announcement.js";
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { createPageTitle } from "#lib/page-title.js";
  import { formatDisplayDateTime } from "#lib/time/date-time.js";
  import CommentSection from "#classic/components/classic/CommentSection.svelte";
  import UserChip from "#classic/components/classic/UserChip.svelte";
  import MarkdownContent from "#classic/components/home/MarkdownContent.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const dateTimeFormat = getDateTimeFormatContext();
  const announcement = $derived(data.result.status === "ready" ? data.result.announcement : null);
</script>

<svelte:head>
  <title
    >{createPageTitle(
      announcement?.title ?? t("announcement.title"),
      announcement ? t("announcement.title") : null
    )}</title
  >
</svelte:head>

{#if announcement}
  <article aria-labelledby="announcement-title">
    <h1 id="announcement-title" class="cv-page-header wrap-break-word">{announcement.title}</h1>
    <div class="flex flex-wrap items-center gap-2">
      <p class="cv-subtitle2 cv-text-secondary">
        {t("announcement.category")}: {t(
          `announcement.categoryName.${announcement.category}`,
          announcement.category
        )}
      </p>
      {#if announcement.createdAt}
        <p class="cv-subtitle2 cv-text-secondary">
          {t("announcement.publishedAt")}:
          <time datetime={announcement.createdAt}
            >{formatDisplayDateTime(announcement.createdAt, text.locale, dateTimeFormat)}</time
          >
        </p>
      {/if}
    </div>
    <hr class="cv-divider my-[1%]" />
    <div class="cv-container-content">
      {#await data.translators then translators}
        {#if translators.length > 0}
          <div class="flex flex-wrap items-center gap-2">
            <p class="cv-body1 cv-text-secondary">{t("announcement.translators")}</p>
            <ul class="flex flex-wrap gap-2">
              {#each translators as translator (translator.id)}
                <li><UserChip name={translator.name} avatar={translator.avatar} /></li>
              {/each}
            </ul>
          </div>
        {/if}
      {/await}
      <br />
      <MarkdownContent
        blocks={announcement.body}
        class="cv-paper cv-elevation-1 p-4 wrap-break-word"
      />
    </div>
  </article>
  <CommentSection
    comments={data.comments}
    locale={text.locale}
    labels={{
      title: t("comment.title"),
      noComment: t("comment.noCommentYet"),
      report: t("comment.reportAbuse")
    }}
  />
{:else}
  <h1 class="cv-page-header">{t("announcement.title")}</h1>
  <div class="cv-container-content">
    <p class="cv-body1" role="status">
      {data.result.status === "unavailable"
        ? t("announcement.noEntry")
        : t("announcement.fetchError")}
    </p>
  </div>
{/if}
