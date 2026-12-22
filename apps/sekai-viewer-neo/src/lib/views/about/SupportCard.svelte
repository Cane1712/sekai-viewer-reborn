<script lang="ts">
  // Asking for support in the brand color (DESIGN.md › Support): `band` tops Now with a slogan
  // picked at random each page load (`#lib/support/slogans`; the ad-free ones only while ads run)
  // and the donation buttons; × hides it on this device for 30 days (`data-support-hidden`, set
  // before first paint by src/app.html). `settings` tops Settings: the title leading to /support,
  // the buttons and Special thanks. 爱发电 comes first for visitors from mainland China. Without
  // donation links set, one button leads to /support.
  import {
    PUBLIC_ADSENSE_CLIENT,
    PUBLIC_ADSENSE_SLOT_DETAIL,
    PUBLIC_ADSENSE_SLOT_LIST,
    PUBLIC_ADSENSE_SLOT_NOW,
    PUBLIC_AFDIAN_URL,
    PUBLIC_KOFI_URL,
    PUBLIC_PATREON_URL
  } from "$app/env/public";
  import close from "@iconify-icons/mdi/close";
  import heart from "@iconify-icons/mdi/heart";
  import { onMount } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import { adConfig, adsOn } from "#lib/ads/ads.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { visitorCountry } from "#lib/support/country.svelte.js";
  import { siteIcons } from "#lib/support/site-icons.js";
  import { siteName } from "#lib/support/site-name.js";
  import { pickSlogan, slogansFor } from "#lib/support/slogans.js";
  import SpecialThanks from "#lib/support/SpecialThanks.svelte";
  import { topSupportersStore } from "#lib/support/top-supporters.svelte.js";
  import {
    donationLinks,
    SUPPORT_HIDDEN_KEY,
    supportHiddenUntil,
    type DonationSite
  } from "#lib/support-links.js";

  let { variant }: { variant: "band" | "settings" } = $props();
  const text = useText();
  const links = $derived(
    donationLinks(PUBLIC_PATREON_URL, PUBLIC_KOFI_URL, PUBLIC_AFDIAN_URL, visitorCountry.china)
  );
  const label = (site: DonationSite): string => siteName(site, text());
  const buttonClass =
    "chamfer press flex min-h-11 items-center gap-2 bg-bg px-3 text-sm font-black text-fg hover:text-hi";

  const choices = slogansFor(
    adsOn(
      adConfig(PUBLIC_ADSENSE_CLIENT, {
        now: PUBLIC_ADSENSE_SLOT_NOW,
        list: PUBLIC_ADSENSE_SLOT_LIST,
        detail: PUBLIC_ADSENSE_SLOT_DETAIL
      })
    )
  );
  // The server renders none, so the line fades in once the page picks one.
  let slogan = $state<string | null>(null);
  onMount(() => {
    visitorCountry.load();
    if (variant === "settings") topSupportersStore.load();
    slogan = pickSlogan(choices, Math.random()).key;
  });

  const hide = (): void => {
    try {
      localStorage.setItem(SUPPORT_HIDDEN_KEY, supportHiddenUntil(Date.now()));
    } catch {
      // Storage blocked: hidden for this visit only.
    }
    document.documentElement.dataset.supportHidden = "";
  };
</script>

<aside
  aria-label={text().t("support.title")}
  class={[
    "chamfer relative flex flex-wrap items-center gap-x-4 gap-y-3 bg-brand p-3 text-brand-fg lg:px-4",
    variant === "band" && "[html[data-support-hidden]_&]:hidden lg:pr-16"
  ]}
>
  <div
    class={[
      "flex min-w-0 flex-1 basis-56 items-center gap-3",
      variant === "band" && "max-lg:pr-10"
    ]}
  >
    <Icon icon={heart} size={24} class="shrink-0" />
    {#if variant === "settings"}
      <a href="/support" class="flex min-h-11 flex-1 items-center gap-2 text-[15px] font-black"
        >{text().t("support.title")}<span class="ml-auto" aria-hidden="true">›</span></a
      >
    {:else}
      <p
        class={[
          "min-h-[1.5em] text-[15px] font-black transition-opacity duration-300",
          slogan ? "opacity-100" : "opacity-0"
        ]}
        aria-live="off"
      >
        {text().t(slogan ?? choices[0].key)}
      </p>
    {/if}
  </div>
  <div class="flex flex-wrap items-center gap-2">
    {#each links as link (link.site)}
      <a href={link.href} target="_blank" rel="noopener noreferrer" class={buttonClass} use:hit>
        <Icon icon={siteIcons[link.site]} size={18} />{label(link.site)}<span class="sr-only">
          ({text().t("support.newWindow")})</span
        >
      </a>
    {:else}
      {#if variant === "band"}
        <a href="/support" class={buttonClass} use:hit>{text().t("support.donate")}</a>
      {/if}
    {/each}
    {#if variant === "band"}
      <button
        type="button"
        class="press absolute top-1 right-1 grid size-11 place-items-center hover:bg-bg/15 lg:top-1/2 lg:right-2 lg:-translate-y-1/2"
        aria-label={text().t("support.band.hide")}
        title={text().t("support.band.hide")}
        onclick={hide}
      >
        <Icon icon={close} size={20} />
      </button>
    {/if}
  </div>
  {#if variant === "settings"}
    <SpecialThanks place="settings" people={topSupportersStore.people} />
  {/if}
</aside>
