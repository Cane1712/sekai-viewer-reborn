<script lang="ts">
  import { PUBLIC_SUPPORT_PAGE_URL } from "$app/env/public";
  import { page } from "$app/state";
  import type { I18nMessages } from "@platform/i18n-runtime";
  import { RouteErrorPanel } from "@platform/ui-shell";
  import { createI18nTranslator, getLocalI18nMessages } from "#lib/i18n/runtime.js";

  const fallbackMessages = getLocalI18nMessages(["common"]);
  const supportPageUrl = PUBLIC_SUPPORT_PAGE_URL?.trim() || undefined;
  const isMessages = (value: unknown): value is I18nMessages =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  // A page-level error keeps the root layout data, so reuse its locale and
  // dictionary; the bundled English source covers layout data without them.
  // (A failed root layout load renders SvelteKit's static error.html instead.)
  const uiLocale = $derived(typeof page.data.uiLocale === "string" ? page.data.uiLocale : "en");
  const messages = $derived(
    isMessages(page.data.i18nMessages)
      ? { ...fallbackMessages, ...page.data.i18nMessages }
      : fallbackMessages
  );
  const translate = $derived(createI18nTranslator(uiLocale, messages));
  const status = $derived(page.status);
  // Only server-side failures (5xx) are worth retrying; 4xx means the request
  // itself cannot succeed, so it gets the not-found copy and a way home.
  const isUnexpected = $derived(status >= 500);
  const title = $derived(
    isUnexpected ? translate("errorPage.title") : translate("errorPage.notFoundTitle")
  );
  const description = $derived(
    isUnexpected ? translate("errorPage.description") : translate("errorPage.notFoundDescription")
  );
  const kicker = $derived(isUnexpected ? translate("errorPage.errorKicker") : String(status));
  const currentUrl = $derived(`${page.url.pathname}${page.url.search}`);
</script>

<svelte:head>
  <title>{status} | {translate("errorPage.kicker")}</title>
</svelte:head>

<RouteErrorPanel
  class="min-h-[calc(100svh-16rem)] items-center"
  titleId="tools-route-error-title"
  notFound={!isUnexpected}
  siteLabel={translate("errorPage.kicker")}
  {kicker}
  {title}
  {description}
  nextStep={isUnexpected ? translate("errorPage.nextStep") : undefined}
  home={{ href: "/", label: translate("shared.action.backToHome") }}
  retry={isUnexpected
    ? { href: currentUrl, label: translate("shared.action.retry"), reload: true }
    : undefined}
  hint={isUnexpected ? translate("errorPage.tryLater") : undefined}
  support={supportPageUrl
    ? { href: supportPageUrl, label: translate("shared.shell.support") }
    : undefined}
  path={page.url.pathname}
/>
