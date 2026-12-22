<script lang="ts">
  // My support (DESIGN.md › My support): the level and when it ends, then the supporter accounts
  // to link and unlink. Signed out, the way to sign in.
  import { onDestroy } from "svelte";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import heartIcon from "@iconify-icons/mdi/heart-outline";
  import { account } from "#lib/account/account.svelte.js";
  import { problemKey, supporter } from "#lib/account/supporter.svelte.js";
  import Icon from "#lib/components/Icon.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import SheetBody from "#lib/components/content/SheetBody.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  import { useText } from "#lib/i18n/context.js";
  import { linkProviders } from "#lib/support/entitlements.js";
  import SupporterBadge from "#lib/support/SupporterBadge.svelte";
  import AccountRow from "./AccountRow.svelte";
  import LinkRow from "./LinkRow.svelte";
  import SupportEnd from "./SupportEnd.svelte";

  const text = useText();
  const t = (key: string): string => text().t(key);

  // Asked for whenever someone is signed in here, also when the page opens with this layer.
  const sub = $derived(account.profile?.sub);
  $effect(() => {
    if (sub) void supporter.loadLinks();
  });
  // Said once: opening the sheet again does not repeat it.
  onDestroy(() => {
    supporter.patreonProblem = null;
  });

  /** The sites to link, and any linked one this deployment cannot link any more. */
  const providers = $derived(
    linkProviders.filter(
      (each) => supporter.links?.available.includes(each) || supporter.links?.linked.includes(each)
    )
  );
</script>

<SheetBody>
  {#if supporter.patreonProblem !== null}
    <p class="text-xs font-bold text-now" role="alert">
      Patreon · {t(problemKey(supporter.patreonProblem))}
    </p>
  {/if}
  {#if !account.profile}
    <RowList as="div"><AccountRow /></RowList>
  {:else}
    <RowList as="div">
      {#if supporter.level}
        <div class={rowClass()}>
          <SupporterBadge level={supporter.level} size={28} decorative />
          <span class="min-w-0 flex-1 text-sm font-bold"
            >{text().f("support.badge", { level: supporter.level })}</span
          >
          <SupportEnd />
        </div>
      {:else}
        <a href="/support" class={rowClass("lg", true)}>
          <Icon icon={heartIcon} class="shrink-0 text-hi" />
          <span class="min-w-0 flex-1 text-sm font-bold">{t("support.title")}</span>
          <Icon icon={chevronRight} class="shrink-0 text-muted" />
        </a>
      {/if}
    </RowList>
    <Section title={t("support.link.accounts")}>
      {#if supporter.links}
        <RowList>
          {#each providers as provider (provider)}
            <LinkRow {provider} linked={supporter.links.linked.includes(provider)} />
          {/each}
        </RowList>
      {:else if supporter.linksFailed}
        <RowList as="div">
          <button
            type="button"
            class={[rowClass(), "press w-full text-left text-xs font-bold text-now underline"]}
            onclick={() => supporter.loadLinks()}>{t("support.link.retry")}</button
          >
        </RowList>
      {:else}
        <div class="lanes h-14 border border-line bg-surf" aria-busy="true"></div>
      {/if}
    </Section>
  {/if}
</SheetBody>
