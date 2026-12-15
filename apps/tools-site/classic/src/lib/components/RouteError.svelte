<!-- Both error pages render it: the group's with the page's dictionary, the root one with
     bundled English. -->
<script lang="ts">
  import { PUBLIC_CONTENT_SITE_BASE_URL } from "$app/env/public";
  import { page } from "$app/state";
  import { resolve } from "$app/paths";
  import { ErrorPage } from "@platform/ui-classic";
  import type { I18nTranslator } from "@platform/i18n-runtime";
  import { crossSiteHref } from "#classic/paths.js";

  let { t }: { t: I18nTranslator } = $props();

  const labels = $derived({
    siteName: t("shell.title"),
    errorKicker: t("errorPage.kicker"),
    notFoundTitle: t("errorPage.notFoundTitle"),
    notFoundDescription: t("errorPage.notFoundDescription"),
    title: t("errorPage.title"),
    description: t("errorPage.description"),
    nextStep: t("errorPage.nextStep"),
    tryLater: t("errorPage.tryLater"),
    home: t("shared.action.backToHome"),
    retry: t("shared.action.retry"),
    support: t("shared.shell.support")
  });
</script>

<svelte:head>
  <title>{page.status} | {labels.siteName}</title>
</svelte:head>

<ErrorPage
  status={page.status}
  path={page.url.pathname}
  homeHref={resolve("/(classic)")}
  retryHref={`${page.url.pathname}${page.url.search}`}
  supportHref={crossSiteHref(PUBLIC_CONTENT_SITE_BASE_URL, "/support")}
  {labels}
/>
