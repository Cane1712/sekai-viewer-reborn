<!-- Patreon is always shown, with the home shortcut's link when none is configured; Ko-fi only
     when configured. Only approved donation hosts are shown. -->
<script lang="ts">
  import "#classic/icons/routes/support.js";
  import { PUBLIC_KOFI_URL, PUBLIC_PATREON_URL } from "$app/env/public";
  import Icon from "@iconify/svelte";
  import { createPageTitle } from "#lib/page-title.js";
  import { getKofiSupportUrl, getPatreonSupportUrl } from "#lib/support-provider-url.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { Patron } from "#classic/server/patrons.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);

  const patreonUrl =
    getPatreonSupportUrl(PUBLIC_PATREON_URL) ?? "https://www.patreon.com/bePatron?u=6503151";
  const kofiUrl = getKofiSupportUrl(PUBLIC_KOFI_URL);
  const patronTiers = ["Happy", "Lucky", "Smile", "Yay"] as const;
  const inTier = (patrons: Patron[], tier: string): Patron[] =>
    patrons.filter((patron) => patron.tier === tier);
  /** Avatars that failed to load show the first letter instead. */
  let failedAvatars = $state<number[]>([]);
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
  <br />
  {#await data.patrons}
    <span
      class="cv-circular-progress"
      style="--cv-circular-size: 24px"
      role="progressbar"
      aria-label={t("supportPage.patronsLoading")}
      ><svg viewBox="22 22 44 44"
        ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
      ></span
    >
  {:then result}
    {#if result.status === "error"}
      <div class="cv-container"><p class="cv-body1">{t("supportPage.patronsLoadFailed")}</p></div>
    {:else if result.status === "ready"}
      <div class="cv-container">
        {#each patronTiers as tier (tier)}
          {@const members = inTier(result.patrons, tier)}
          <h3 class="cv-subtitle1 font-semibold">{tf("supportPage.patronTier", { tier })}</h3>
          <ul class="grid grid-cols-12 gap-2 py-1">
            {#each members.length > 0 ? members : [null] as patron, index (patron?.id ?? index)}
              <li class="col-span-12 flex items-center gap-2 md:col-span-4 lg:col-span-3">
                {#if patron}
                  <span class="cv-avatar"
                    >{#if patron.avatarUrl && !failedAvatars.includes(patron.id)}<img
                        src={patron.avatarUrl}
                        onerror={() => (failedAvatars = [...failedAvatars, patron.id])}
                        {@attach (image: HTMLImageElement) => {
                          // An image that failed before the handler was attached (a cached
                          // 404) never fires `error` again.
                          if (image.complete && image.naturalWidth === 0 && image.currentSrc) {
                            failedAvatars = [...failedAvatars, patron.id];
                          }
                        }}
                        alt={patron.name}
                        referrerpolicy="no-referrer"
                        loading="lazy"
                      />{:else}{patron.name.slice(0, 1)}{/if}</span
                  >
                  <span class="cv-body1">{patron.name}</span>
                {:else}
                  <span class="cv-avatar">NA</span>
                  <span class="cv-body1">N/A</span>
                {/if}
              </li>
            {/each}
          </ul>
        {/each}
      </div>
    {/if}
  {:catch}
    <div class="cv-container"><p class="cv-body1">{t("supportPage.patronsLoadFailed")}</p></div>
  {/await}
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
