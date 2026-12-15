<!-- `compact` is the home widget's form: title and category only. -->
<script lang="ts">
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import type { I18nTranslator } from "@platform/i18n-runtime";
  import { formatDisplayDateTime } from "#lib/time/date-time.js";
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";

  type Announcement = {
    id: number;
    title: string;
    description: string;
    category: string;
    isPin: boolean;
    createdAt: string | null;
  };

  let {
    announcement,
    t,
    uiLocale,
    compact = false,
    headingLevel = 2
  }: {
    announcement: Announcement;
    t: I18nTranslator;
    uiLocale: string;
    compact?: boolean;
    headingLevel?: 2 | 3;
  } = $props();

  const dateTimeFormat = getDateTimeFormatContext();

  const categoryLabel = $derived(
    t(`announcement.categoryName.${announcement.category}`, announcement.category)
  );
</script>

<a
  class="cv-link block"
  href={resolve("/(classic)/announcement/[id]", { id: String(announcement.id) })}
>
  <article class="cv-card">
    <div class="cv-card-content">
      <svelte:element this={`h${headingLevel}`} class="cv-h5">
        {#if announcement.isPin}
          <Icon
            icon="mdi:pin"
            class="inline-block size-[1.2em] align-baseline"
            aria-label={t("announcement.pinned")}
            role="img"
          />
        {/if}
        {announcement.title}
      </svelte:element>
      {#if !compact && announcement.description}
        <p class="cv-body1">{announcement.description}</p>
      {/if}
      {#if compact}
        <p class="cv-subtitle2 cv-text-secondary">
          {t("announcement.category")}: {categoryLabel}
        </p>
      {/if}
    </div>
    {#if !compact}
      <div class="cv-card-content flex flex-wrap items-center gap-2">
        <p class="cv-subtitle2 cv-text-secondary">
          {t("announcement.category")}: {categoryLabel}
        </p>
        {#if announcement.createdAt}
          <p class="cv-subtitle2 cv-text-secondary">
            {t("announcement.publishedAt")}:
            <time datetime={announcement.createdAt}
              >{formatDisplayDateTime(announcement.createdAt, uiLocale, dateTimeFormat)}</time
            >
          </p>
        {/if}
      </div>
    {/if}
  </article>
</a>
