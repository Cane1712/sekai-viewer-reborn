<!-- The running version comes from the layout data, so "Current" marks the notes of this
     build. -->
<script lang="ts">
  import { createPageTitle } from "#content/lib/page-title.js";
  import { resolveSiteVersion, siteUpdates } from "#content/lib/site-updates.js";
  import { formatSiteVersionLabel } from "#content/lib/site-version-label.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const pageTitle = $derived(t("updates.title"));
  const currentVersion = $derived(resolveSiteVersion(data.siteVersion));
  const currentVersionLabel = $derived(
    formatSiteVersionLabel(t("updates.currentVersion"), currentVersion)
  );
</script>

<svelte:head>
  <title>{createPageTitle(pageTitle)}</title>
</svelte:head>

<h1 id="updates-title" class="cv-page-header">{pageTitle}</h1>
<p class="cv-body2 cv-text-secondary">{currentVersionLabel}</p>

<div class="cv-container-content">
  <ol class="flex flex-col gap-4" aria-labelledby="updates-title">
    {#each siteUpdates as update, index (update.version)}
      <li>
        <article aria-labelledby={`site-update-title-${index}`} class="cv-card">
          <div class="cv-card-content">
            <p class="cv-overline cv-text-secondary">
              <span class="sr-only">{t("updates.versionLabel")}</span>
              {update.version}
            </p>
            <h2 id={`site-update-title-${index}`} class="cv-h6">
              {t(update.titleKey)}
              {#if update.version === currentVersion}
                <span class="cv-chip cv-chip--small cv-chip--primary ms-2 align-middle"
                  ><span class="cv-chip__label">{t("updates.current")}</span></span
                >
              {/if}
            </h2>
            <p class="cv-body2 cv-text-secondary mt-1">{t(update.summaryKey)}</p>
            {#if update.changeKeys.length > 0}
              <ul class="cv-body2 mt-2 list-disc ps-6">
                {#each update.changeKeys as changeKey (changeKey)}
                  <li>{t(changeKey)}</li>
                {/each}
              </ul>
            {/if}
          </div>
        </article>
      </li>
    {/each}
  </ol>
</div>
