<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { focusRing } from "#lib/styles/model-browser.js";

  /** Shared head of the Live2D and Chibi studios: breadcrumb, title, status, and model code. */
  interface Props extends HTMLAttributes<HTMLElement> {
    breadcrumbLabel: string;
    /** The studio list the breadcrumb links back to. */
    backHref: string;
    backLabel: string;
    title: string;
    /** True when `title` is interface text (a fallback), not a model name from game data. */
    titleIsUiText?: boolean;
    titleId: string;
    /** Internal model name, shown in a monospace pill. */
    modelCode?: string;
    /** The status pill; the page owns its live-region semantics. */
    status: Snippet;
  }

  let {
    breadcrumbLabel,
    backHref,
    backLabel,
    title,
    titleIsUiText = false,
    titleId,
    modelCode,
    status,
    ...rest
  }: Props = $props();
</script>

<header class="flex min-w-0 flex-col gap-2" {...rest}>
  <nav class="breadcrumbs py-0 text-sm text-(--archive-text-muted)" aria-label={breadcrumbLabel}>
    <ul>
      <li>
        <a
          href={backHref}
          class={`inline-flex min-h-11 items-center rounded-lg font-semibold text-(--archive-text-strong) ${focusRing}`}
          >{backLabel}</a
        >
      </li>
    </ul>
  </nav>
  <h1
    id={titleId}
    class="text-2xl font-bold tracking-tight break-all text-(--archive-text-strong) sm:text-3xl"
    data-i18n-keep={titleIsUiText ? undefined : ""}
  >
    {title}
  </h1>
  <div class="flex flex-wrap items-center gap-2">
    {@render status()}
    {#if modelCode}
      <code
        class="inline-flex h-8 items-center rounded-full border border-(--archive-border-subtle) px-3 font-mono text-xs break-all text-(--archive-text-muted)"
        >{modelCode}</code
      >
    {/if}
  </div>
</header>
