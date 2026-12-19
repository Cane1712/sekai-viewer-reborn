<script lang="ts">
  // Support (`/support`): the donation links the deployment sets, the supporters from Patreon
  // and Ko-fi by site and tier (when set up), then following and contributing. Every link opens the other
  // site in a new window.
  import { PUBLIC_KOFI_URL, PUBLIC_PATREON_URL } from "$app/env/public";
  import type { IconifyIcon } from "@iconify/svelte";
  import coffee from "@iconify-icons/mdi/coffee";
  import github from "@iconify-icons/mdi/github";
  import openInNew from "@iconify-icons/mdi/open-in-new";
  import patreon from "@iconify-icons/mdi/patreon";
  import twitter from "@iconify-icons/mdi/twitter";
  import Icon from "#lib/components/Icon.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { kofiUrl, patreonUrl } from "#lib/support-links.js";
  import type { SupporterSite } from "#lib/supporters.js";

  let {
    enabled,
    supporters
  }: {
    /** Patreon or Ko-fi is set up: the supporters' place is kept while they load. */
    enabled: boolean;
    supporters: Promise<readonly SupporterSite[]>;
  } = $props();

  type Link = { readonly href: string; readonly icon: IconifyIcon; readonly label: string };

  const text = useText();
  const donations = $derived(
    [
      { href: patreonUrl(PUBLIC_PATREON_URL), icon: patreon, label: "Patreon" },
      { href: kofiUrl(PUBLIC_KOFI_URL), icon: coffee, label: "Ko-fi" }
    ].filter((link): link is Link => link.href !== null)
  );
  const others = $derived<Link[]>([
    { href: "https://twitter.com/SekaiViewer", icon: twitter, label: text().t("support.followX") },
    {
      href: "https://github.com/Sekai-World/sekai-viewer-reborn",
      icon: github,
      label: text().t("support.code")
    }
  ]);
</script>

<svelte:head
  ><title>{text().f("page.title", { page: text().t("support.title") })}</title></svelte:head
>

{#snippet links(items: readonly Link[])}
  <ul class="flex flex-col gap-px border border-line bg-line">
    {#each items as link (link.href)}
      <li>
        <a
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          class="group flex min-h-14 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
        >
          <span class="grid size-9 shrink-0 place-items-center bg-brand text-brand-fg">
            <Icon icon={link.icon} size={20} />
          </span>
          <span class="min-w-0 flex-1 text-sm font-bold">
            {link.label}<span class="sr-only"> ({text().t("support.newWindow")})</span>
          </span>
          <Icon icon={openInNew} size={16} class="shrink-0 text-muted group-hover:text-hi" />
        </a>
      </li>
    {/each}
  </ul>
{/snippet}

<div data-reveal class="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 lg:p-8">
  <h1 class="sr-only">{text().t("support.title")}</h1>
  {#if donations.length > 0}
    <Section title={text().t("support.donate")}>{@render links(donations)}</Section>
  {/if}
  {#if enabled}
    {#await supporters}
      <Section title={text().t("support.supporters")}>
        <div class="lanes h-24 border border-line bg-surf" aria-busy="true"></div>
      </Section>
    {:then sites}
      {#if sites.length > 0}
        <Section title={text().t("support.supporters")}>
          <div class="flex flex-col gap-px border border-line bg-line">
            {#each sites as entry (entry.site)}
              <h4 class="bg-bg px-3 py-1.5 text-[11px] font-black tracking-wider text-muted">
                {entry.site}
              </h4>
              {#each entry.tiers as tier (`${tier.tips}:${tier.amountCents}:${tier.title}`)}
                <div class="flex flex-col gap-2 bg-surf p-3">
                  {#if tier.tips}<h5 class="text-xs font-bold text-hi">
                      {text().t("support.tips")}
                    </h5>
                  {:else if tier.title}<h5 class="text-xs font-bold text-hi">{tier.title}</h5>{/if}
                  <ul class="flex flex-wrap gap-x-4 gap-y-1.5 text-sm font-bold">
                    {#each tier.names as name, index (index)}<li>{name}</li>{/each}
                  </ul>
                </div>
              {/each}
            {/each}
          </div>
        </Section>
      {/if}
    {/await}
  {/if}
  <Section title={text().t("support.other")}>{@render links(others)}</Section>
</div>
