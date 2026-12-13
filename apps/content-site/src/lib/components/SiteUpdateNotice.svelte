<script lang="ts">
  import Icon from "@iconify/svelte";
  import "#lib/icons/mdi.js";

  let {
    version,
    title,
    alert = true,
    message,
    actionLabel,
    actionIcon = "mdi:arrow-right",
    dismissLabel,
    onRead,
    onDismiss
  }: {
    version?: string;
    title: string;
    /** `false` when the caller already renders the notice inside a live region. */
    alert?: boolean;
    message: string;
    actionLabel: string;
    actionIcon?: string;
    dismissLabel: string;
    onRead: () => void;
    onDismiss: () => void;
  } = $props();
</script>

<!--
  A slim strip. Release notes: the version chip stands in for the visible title, and the
  summary takes one line (two on phones). New deployment: the title and the warning in
  the message stay readable, so the text wraps to two lines (more on phones).
-->
<section
  class="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-(--archive-border-subtle) bg-(--archive-surface-default) py-1 ps-4 pe-1 text-sm text-(--archive-text-muted) sm:gap-3"
  role={alert ? "alert" : undefined}
>
  {#if version}
    <span class="badge badge-sm badge-soft badge-primary max-w-32 shrink-0 truncate font-extrabold"
      >{version}</span
    >
  {/if}
  <div
    class={`min-w-0 flex-1 py-1 ${version ? "line-clamp-2 sm:block sm:truncate" : "sm:line-clamp-2"}`}
    title={version ? message : `${title} ${message}`}
  >
    <h2 class={version ? "sr-only" : "inline font-semibold text-(--archive-text-strong)"}>
      {title}
    </h2>
    <span>{message}</span>
  </div>
  <button
    type="button"
    class="btn btn-ghost btn-sm min-h-11 min-w-11 shrink-0 gap-1 px-2 font-bold text-(--archive-text-strong)"
    aria-label={actionLabel}
    onclick={onRead}
  >
    <span class={version ? "hidden sm:inline" : ""}>{actionLabel}</span>
    <Icon
      icon={actionIcon}
      class={`size-4 ${actionIcon === "mdi:arrow-right" ? "rtl:-scale-x-100" : ""}`}
      aria-hidden="true"
    />
  </button>
  <button
    type="button"
    class="btn btn-ghost btn-square btn-sm min-h-11 min-w-11 shrink-0 text-(--archive-text-muted)"
    aria-label={dismissLabel}
    onclick={onDismiss}
  >
    <Icon icon="mdi:close" class="size-4" aria-hidden="true" />
  </button>
</section>
