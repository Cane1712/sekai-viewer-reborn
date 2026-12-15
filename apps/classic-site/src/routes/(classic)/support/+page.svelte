<!-- Patreon is always shown, with the home shortcut's link when none is configured; Ko-fi only
     when configured. Only approved donation hosts are shown. -->
<script lang="ts">
  import "#classic/icons/routes/support.js";
  import { PUBLIC_KOFI_URL, PUBLIC_PATREON_URL } from "$app/env/public";
  import Icon from "@iconify/svelte";
  import { createPageTitle } from "#content/lib/page-title.js";
  import { getKofiSupportUrl, getPatreonSupportUrl } from "#content/lib/support-provider-url.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  const text = getClassicText();
  const t = $derived(text.t);

  const patreonUrl =
    getPatreonSupportUrl(PUBLIC_PATREON_URL) ?? "https://www.patreon.com/bePatron?u=6503151";
  const kofiUrl = getKofiSupportUrl(PUBLIC_KOFI_URL);
</script>

<svelte:head>
  <title>{createPageTitle(t("supportPage.title"))}</title>
</svelte:head>

{#snippet externalLink(href: string, label: string)}
  <a
    class="cv-link cv-link--primary cv-body1 inline-flex items-center gap-1 break-all"
    {href}
    target="_blank"
    rel="noopener noreferrer"
  >
    {label}<Icon icon="mdi:open-in-new" class="size-[1em] shrink-0" aria-hidden="true" /><span
      class="sr-only">({t("shared.shell.opensInNewWindow")})</span
    >
  </a>
{/snippet}

{#snippet sectionHeading(id: string, label: string, icon: string)}
  <h2 {id} class="cv-page-header cv-subtitle1 cv-bold inline-flex items-center gap-1">
    {label}
    <Icon {icon} class="size-[1em]" aria-hidden="true" />
  </h2>
{/snippet}

<h1 class="cv-page-header">{t("supportPage.title")}</h1>
<br />
<p class="cv-body1">{t("supportPage.description")}</p>
<br />

<section aria-labelledby="support-patreon">
  {@render sectionHeading("support-patreon", "Patreon", "mdi:patreon")}
  <p class="cv-body1">{t("supportPage.patreonDescription")}</p>
  {@render externalLink(patreonUrl, t("supportPage.becomePatron"))}
</section>
<br />

{#if kofiUrl}
  <section aria-labelledby="support-kofi">
    {@render sectionHeading("support-kofi", "Ko-fi", "mdi:coffee")}
    <p class="cv-body1">{t("supportPage.kofiDescription")}</p>
    {@render externalLink(kofiUrl, t("supportPage.kofiLink"))}
  </section>
  <br />
{/if}

<section aria-labelledby="support-translation">
  {@render sectionHeading(
    "support-translation",
    t("supportPage.translationTitle"),
    "mdi:translate"
  )}
  <p class="cv-body1">{t("supportPage.translationDescription")}</p>
  {@render externalLink(
    "https://github.com/Sekai-World/sekai-i18n-reborn",
    "Sekai-World/sekai-i18n-reborn"
  )}
</section>
<br />

<section aria-labelledby="support-development">
  {@render sectionHeading("support-development", t("supportPage.developmentTitle"), "mdi:github")}
  <p class="cv-body1">{t("supportPage.developmentDescription")}</p>
  {@render externalLink(
    "https://github.com/Sekai-World/sekai-viewer-reborn",
    "Sekai-World/sekai-viewer-reborn"
  )}
</section>
<br />

<section aria-labelledby="support-follow">
  {@render sectionHeading("support-follow", t("support.followX"), "mdi:twitter")}
  <p class="cv-body1">{t("support.followXDescription")}</p>
  {@render externalLink("https://twitter.com/SekaiViewer", "@SekaiViewer")}
</section>
