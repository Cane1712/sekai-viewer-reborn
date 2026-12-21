<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  // The update log (`/updates`): every release, newest first, the running one marked Current.
  import { version } from "../../../../package.json";
  import { useText } from "#lib/i18n/context.js";
  import { siteUpdates, updateKey } from "#lib/site-updates.js";

  const text = useText();
</script>

<svelte:head
  ><title>{text().f("page.title", { page: text().t("updates.title") })}</title></svelte:head
>

<div data-reveal class="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 lg:p-8">
  <h1 class="sr-only">{text().t("updates.title")}</h1>
  <RowList as="ol">
    {#each siteUpdates as update (update.version)}
      {@const id = `update-${update.version}`}
      <li>
        <article aria-labelledby={id} class="flex flex-col gap-2 bg-surf p-4">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span class="font-mono text-sm font-bold text-hi">
              <span class="sr-only">{text().t("updates.version")}</span>
              {update.version}
            </span>
            <h2 {id} class="text-base font-black">
              {text().t(updateKey(update.version, "title"))}
            </h2>
            {#if update.version === version}
              <span class="bg-brand px-2 py-0.5 text-xs font-bold text-brand-fg"
                >{text().t("updates.current")}</span
              >
            {/if}
          </div>
          <p class="text-sm text-muted">{text().t(updateKey(update.version, "summary"))}</p>
          <ul class="flex list-disc flex-col gap-1 ps-5 text-sm">
            {#each update.changes as change (change)}
              <li>{text().t(updateKey(update.version, `change.${change}`))}</li>
            {/each}
          </ul>
        </article>
      </li>
    {/each}
  </RowList>
</div>
