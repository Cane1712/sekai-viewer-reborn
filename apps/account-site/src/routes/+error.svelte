<script lang="ts">
  import { PUBLIC_SUPPORT_PAGE_URL } from "$app/env/public";
  import { page } from "$app/state";
  import { RouteErrorPanel } from "@platform/ui-shell";
  import { errorCopy, homeCopy, siteName } from "#lib/copy.js";

  const supportPageUrl = PUBLIC_SUPPORT_PAGE_URL?.trim() || undefined;
  const status = $derived(page.status);
  // Only server-side failures (5xx) are worth retrying; 4xx means the request
  // itself cannot succeed, so it gets the not-found copy and a way home.
  const isUnexpected = $derived(status >= 500);
  const title = $derived(isUnexpected ? errorCopy.title : errorCopy.notFoundTitle);
  const description = $derived(
    isUnexpected ? errorCopy.description : errorCopy.notFoundDescription
  );
  const kicker = $derived(isUnexpected ? errorCopy.errorKicker : String(status));
  const currentUrl = $derived(`${page.url.pathname}${page.url.search}`);
</script>

<svelte:head>
  <title>{status} | {siteName}</title>
</svelte:head>

<main id="main-content">
  <RouteErrorPanel
    class="min-h-svh items-center"
    titleId="account-route-error-title"
    notFound={!isUnexpected}
    siteLabel={siteName}
    {kicker}
    {title}
    {description}
    nextStep={isUnexpected ? errorCopy.nextStep : undefined}
    home={{ href: "/", label: errorCopy.backToHome }}
    retry={isUnexpected ? { href: currentUrl, label: errorCopy.retry, reload: true } : undefined}
    hint={isUnexpected ? errorCopy.tryLater : undefined}
    support={supportPageUrl ? { href: supportPageUrl, label: homeCopy.navSupport } : undefined}
    path={page.url.pathname}
  />
</main>
