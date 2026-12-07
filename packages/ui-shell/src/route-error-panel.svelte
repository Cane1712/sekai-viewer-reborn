<script lang="ts">
  import Icon from "@iconify/svelte";
  import {
    homeVariantOutlineIcon,
    informationOutlineIcon,
    mapSearchOutlineIcon,
    refreshCircleIcon,
    reloadIcon
  } from "./icons";
  import type { RouteErrorPanelProps } from "./route-error-panel.types";

  let {
    notFound,
    kicker,
    siteLabel,
    title,
    description,
    nextStep,
    home,
    retry,
    hint,
    support,
    path,
    titleId = "route-error-title",
    class: className = "",
    panelClass = ""
  }: RouteErrorPanelProps = $props();

  const statusIcon = $derived(notFound ? mapSearchOutlineIcon : refreshCircleIcon);
</script>

<div class={["flex justify-center px-3 py-8 sm:px-6 lg:py-12", className]}>
  <section
    aria-labelledby={titleId}
    class={[
      "card w-full max-w-160 rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default) text-center",
      panelClass
    ]}
  >
    <div class="card-body items-center gap-6 px-6 py-10 sm:px-10">
      <div
        class="grid size-20 shrink-0 place-items-center rounded-full border border-primary/20 bg-primary/10 text-primary"
      >
        <Icon icon={statusIcon} class="size-10" aria-hidden="true" />
      </div>

      <div class="flex max-w-xl min-w-0 flex-col items-center gap-2">
        <p class="flex flex-wrap justify-center gap-x-1.5 text-sm font-semibold text-primary">
          {#if siteLabel}
            <span>{siteLabel}</span>
            <span aria-hidden="true">·</span>
          {/if}
          <span>{kicker}</span>
        </p>
        <h1 id={titleId} class="text-3xl/tight font-bold text-(--archive-text-strong)">
          {title}
        </h1>
        <p class="mt-2 text-base/7 text-(--archive-text-default)">{description}</p>
        {#if nextStep}
          <p class="text-sm/6 text-(--archive-text-muted)">{nextStep}</p>
        {/if}
      </div>

      <div class="card-actions justify-center gap-3">
        <a class="btn btn-primary min-h-11" href={home.href}>
          <Icon icon={homeVariantOutlineIcon} class="size-5" aria-hidden="true" />
          {home.label}
        </a>
        {#if retry}
          <a
            class="btn btn-outline min-h-11"
            href={retry.href}
            data-sveltekit-reload={retry.reload ? "" : undefined}
          >
            <Icon icon={reloadIcon} class="size-5" aria-hidden="true" />
            {retry.label}
          </a>
        {/if}
      </div>

      {#if hint}
        <div class="alert alert-soft w-full max-w-xl text-start">
          <Icon icon={informationOutlineIcon} class="size-5 shrink-0" aria-hidden="true" />
          <span>{hint}</span>
          {#if support}
            <a class="btn btn-ghost btn-sm min-h-11" href={support.href}>{support.label}</a>
          {/if}
        </div>
      {/if}

      <p
        class="line-clamp-2 max-w-full rounded-box bg-(--archive-surface-sunken) px-3 py-1 font-mono text-xs break-all text-(--archive-text-muted)"
        title={path}
        dir="ltr"
      >
        {path}
      </p>
    </div>
  </section>
</div>
