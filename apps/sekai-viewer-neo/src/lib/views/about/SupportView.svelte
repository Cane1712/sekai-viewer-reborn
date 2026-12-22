<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  // Support (`/support`): the donation links the deployment sets (爱发电 first for mainland
  // China), what supporting brings, the supporters from Patreon, Ko-fi and 爱发电 by site and tier (when
  // set up), then following and contributing. Every link opens the other
  // site in a new window.
  import {
    PUBLIC_ADSENSE_CLIENT,
    PUBLIC_ADSENSE_SLOT_DETAIL,
    PUBLIC_ADSENSE_SLOT_LIST,
    PUBLIC_ADSENSE_SLOT_NOW,
    PUBLIC_AFDIAN_URL,
    PUBLIC_KOFI_URL,
    PUBLIC_PATREON_URL
  } from "$app/env/public";
  import accountHeart from "@iconify-icons/mdi/account-heart";
  import adsOff from "@iconify-icons/mdi/advertisements-off";
  import badge from "@iconify-icons/mdi/decagram";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import star from "@iconify-icons/mdi/star-shooting";
  import voteIcon from "@iconify-icons/mdi/vote-outline";
  import { onMount } from "svelte";
  import { adConfig, adsOn } from "#lib/ads/ads.js";
  import { visitorCountry } from "#lib/support/country.svelte.js";
  import type { IconifyIcon } from "@iconify/svelte";
  import github from "@iconify-icons/mdi/github";
  import openInNew from "@iconify-icons/mdi/open-in-new";
  import twitter from "@iconify-icons/mdi/twitter";
  import Icon from "#lib/components/Icon.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  import { useText } from "#lib/i18n/context.js";
  import { donationLinks, type DonationSite } from "#lib/support-links.js";
  import { levelOfTier } from "#lib/support/entitlements.js";
  import { siteIcons } from "#lib/support/site-icons.js";
  import SupporterBadge from "#lib/support/SupporterBadge.svelte";
  import type { SupporterSite } from "#lib/supporters.js";

  let {
    enabled,
    supporters
  }: {
    /** A site with supporters is set up: the supporters' place is kept while they load. */
    enabled: boolean;
    supporters: Promise<readonly SupporterSite[]>;
  } = $props();

  type Link = { readonly href: string; readonly icon: IconifyIcon; readonly label: string };

  const text = useText();
  const siteName = (site: DonationSite) => (site === "afdian" ? text().t("support.afdian") : site);
  // 爱发电 comes first for visitors from mainland China (`/api/visitor/country`).
  onMount(() => visitorCountry.load());
  const donations = $derived<Link[]>(
    donationLinks(PUBLIC_PATREON_URL, PUBLIC_KOFI_URL, PUBLIC_AFDIAN_URL, visitorCountry.china).map(
      (link) => ({
        href: link.href,
        icon: siteIcons[link.site],
        label: siteName(link.site)
      })
    )
  );
  // What supporting brings (`support.perk.*`): ad-free only while ads run.
  const showAdFree = adsOn(
    adConfig(PUBLIC_ADSENSE_CLIENT, {
      now: PUBLIC_ADSENSE_SLOT_NOW,
      list: PUBLIC_ADSENSE_SLOT_LIST,
      detail: PUBLIC_ADSENSE_SLOT_DETAIL
    })
  );
  const perks = $derived(
    [
      showAdFree && { icon: adsOff, key: "support.perk.adFreeFrom" },
      { icon: badge, key: "support.perk.badge" },
      { icon: voteIcon, key: "support.perk.vote", href: "/vote" },
      { icon: accountHeart, key: "support.perk.name" },
      { icon: star, key: "support.perk.top" }
    ].filter((perk): perk is { icon: IconifyIcon; key: string; href?: string } => Boolean(perk))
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
  <RowList>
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
  </RowList>
{/snippet}

<div data-reveal class="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 lg:p-8">
  <h1 class="sr-only">{text().t("support.title")}</h1>
  {#if donations.length > 0}
    <Section title={text().t("support.donate")}>{@render links(donations)}</Section>
  {/if}
  <Section title={text().t("support.perks")}>
    <RowList>
      {#each perks as perk (perk.key)}
        <li class="grid bg-surf">
          <svelte:element
            this={perk.href ? "a" : "div"}
            href={perk.href}
            class={rowClass("lg", perk.href !== undefined)}
          >
            <Icon icon={perk.icon} size={22} class="shrink-0 text-hi" />
            <span class="min-w-0 flex-1 text-sm font-bold">{text().t(perk.key)}</span>
            {#if perk.href}<Icon icon={chevronRight} class="shrink-0 text-muted" />{/if}
          </svelte:element>
        </li>
      {/each}
    </RowList>
  </Section>
  {#if enabled}
    {#await supporters}
      <Section title={text().t("support.supporters")}>
        <div class="lanes h-24 border border-line bg-surf" aria-busy="true"></div>
      </Section>
    {:then sites}
      {#if sites.length > 0}
        <Section title={text().t("support.supporters")}>
          <RowList as="div">
            {#each sites as entry (entry.site)}
              <h4 class="bg-bg px-3 py-1.5 text-[11px] font-black tracking-wider text-muted">
                {siteName(entry.site)}
              </h4>
              {#each entry.tiers as tier (`${tier.tips}:${tier.amountCents}:${tier.title}`)}
                {@const level = levelOfTier(entry.site, tier)}
                <div class="flex flex-col gap-2 bg-surf p-3">
                  {#if tier.tips}<h5 class="text-xs font-bold text-hi">
                      {text().t("support.tips")}
                    </h5>
                  {:else if tier.title}<h5
                      class="flex items-center gap-1.5 text-xs font-bold text-hi"
                    >
                      {#if level}<SupporterBadge {level} />{/if}{tier.title}
                    </h5>{/if}
                  <ul class="flex flex-wrap gap-x-4 gap-y-1.5 text-sm font-bold">
                    {#each tier.names as name, index (index)}<li>{name}</li>{/each}
                  </ul>
                </div>
              {/each}
            {/each}
          </RowList>
        </Section>
      {/if}
    {/await}
  {/if}
  <Section title={text().t("support.other")}>{@render links(others)}</Section>
</div>
