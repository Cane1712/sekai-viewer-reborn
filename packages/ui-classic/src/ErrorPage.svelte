<!-- The route error page of every classic app. A 4xx reads as "not found" and offers the way
     home; a 5xx also offers a retry, the try-later hint and the support page. The app sets the
     document title. -->
<script lang="ts" module>
  export type ClassicErrorPageLabels = {
    /** The overline before the status, e.g. "Sekai Viewer". */
    siteName: string;
    /** The overline in place of the status for an unexpected error. */
    errorKicker: string;
    notFoundTitle: string;
    notFoundDescription: string;
    title: string;
    description: string;
    nextStep: string;
    tryLater: string;
    home: string;
    retry: string;
    support: string;
  };
</script>

<script lang="ts">
  import Icon from "@iconify/svelte";
  import { classicIcon } from "./icons";

  type Props = {
    status: number;
    /** The address that failed; shown without its query. */
    path: string;
    homeHref: string;
    /** The failed address with its query, reloaded in full by the retry button. */
    retryHref: string;
    /** The support page; offered with unexpected errors only. */
    supportHref?: string;
    labels?: Partial<ClassicErrorPageLabels>;
  };

  let { status, path, homeHref, retryHref, supportHref, labels = {} }: Props = $props();

  const text = $derived<ClassicErrorPageLabels>({
    siteName: "Sekai Viewer",
    errorKicker: "Page unavailable",
    notFoundTitle: "We couldn't find that page.",
    notFoundDescription: "The link may be outdated, or this page does not exist.",
    title: "This page couldn't load.",
    description: "Something got in the way while loading this page.",
    nextStep: "You can head back to the home page or try loading this page again.",
    tryLater: "If this keeps happening, please try again later.",
    home: "Back to home",
    retry: "Retry",
    support: "Support",
    ...labels
  });

  const headingId = $props.id();
  // Only server-side failures are worth retrying; a 4xx cannot succeed on a second try.
  const unexpected = $derived(status >= 500);
</script>

<section class="cv-error-page" aria-labelledby={headingId}>
  <p class="cv-overline cv-text-secondary">
    <span>{text.siteName}</span>
    <span aria-hidden="true"> · </span>
    <span>{unexpected ? text.errorKicker : String(status)}</span>
  </p>
  <h1 id={headingId} class="cv-page-header">
    {unexpected ? text.title : text.notFoundTitle}
  </h1>
  <div class="cv-container-content">
    <div
      class={["cv-alert", unexpected ? "cv-alert--error" : "cv-alert--warning"]}
      role={unexpected ? "alert" : "status"}
    >
      <span class="cv-alert__icon" aria-hidden="true">
        <Icon
          icon={classicIcon(unexpected ? "mdi:alert-circle-outline" : "mdi:alert-outline")}
          width="22"
          height="22"
        />
      </span>
      <div class="cv-alert__message">
        <p class="cv-body2">{unexpected ? text.description : text.notFoundDescription}</p>
        {#if unexpected}
          <p class="cv-body2">{text.nextStep}</p>
        {/if}
      </div>
    </div>
    <p class="cv-body2 cv-text-secondary cv-error-page__path"><code>{path}</code></p>
    <div class="cv-error-page__actions">
      <a class="cv-button cv-button--contained" href={homeHref}>{text.home}</a>
      {#if unexpected}
        <a class="cv-button cv-button--outlined" href={retryHref} data-sveltekit-reload>
          {text.retry}
        </a>
        {#if supportHref}
          <a class="cv-button" href={supportHref}>{text.support}</a>
        {/if}
      {/if}
    </div>
    {#if unexpected}
      <p class="cv-caption cv-text-secondary cv-error-page__hint">{text.tryLater}</p>
    {/if}
  </div>
</section>
