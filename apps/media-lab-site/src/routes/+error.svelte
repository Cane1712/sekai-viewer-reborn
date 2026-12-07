<script lang="ts">
  import { PUBLIC_SUPPORT_PAGE_URL } from "$app/env/public";
  import { page } from "$app/state";
  import { RouteErrorPanel } from "@platform/ui-shell";
  import { createI18nTranslator, getLocalI18nMessages } from "#lib/i18n/runtime.js";

  const fallbackMessages = getLocalI18nMessages(["common"]);
  const translate = createI18nTranslator("en", fallbackMessages);
  const supportPageUrl = PUBLIC_SUPPORT_PAGE_URL?.trim() || undefined;
  const status = $derived(page.status);
  const notFound = $derived(status === 404);
  const title = $derived(
    notFound ? translate("errorPage.notFoundTitle") : translate("errorPage.title")
  );
  const description = $derived(
    notFound ? translate("errorPage.notFoundDescription") : translate("errorPage.description")
  );
  const kicker = $derived(notFound ? String(status) : translate("errorPage.errorKicker"));
  const currentUrl = $derived(`${page.url.pathname}${page.url.search}`);
</script>

<svelte:head>
  <title>{status} | {translate("shell.title")}</title>
</svelte:head>

<RouteErrorPanel
  class="min-h-[calc(100svh-16rem)] items-center"
  titleId="media-lab-route-error-title"
  {notFound}
  siteLabel={translate("errorPage.kicker")}
  {kicker}
  {title}
  {description}
  nextStep={translate("errorPage.nextStep")}
  home={{ href: "/", label: translate("shared.action.backToHome") }}
  retry={{ href: currentUrl, label: translate("shared.action.retry") }}
  hint={notFound ? undefined : translate("errorPage.tryLater")}
  support={supportPageUrl
    ? { href: supportPageUrl, label: translate("shared.shell.support") }
    : undefined}
  path={page.url.pathname}
/>
