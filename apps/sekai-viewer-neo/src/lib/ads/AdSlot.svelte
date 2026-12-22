<script lang="ts">
  // One AdSense unit (DESIGN.md › Ads): an "Ad" label and "Remove ads ›" to /support above a
  // bordered box with room kept for the ad. Nothing renders without a unit for the place; the box
  // is hidden before first paint for ad-free visitors (`data-ad-free`) and collapses when AdSense
  // has nothing to show. A box that is not on screen (the phone list on a desktop) is not filled.
  import {
    PUBLIC_ADSENSE_CLIENT,
    PUBLIC_ADSENSE_SLOT_DETAIL,
    PUBLIC_ADSENSE_SLOT_LIST,
    PUBLIC_ADSENSE_SLOT_NOW
  } from "$app/env/public";
  import { onMount } from "svelte";
  import { useText } from "#lib/i18n/context.js";
  import { adConfig, isAdFree, loadAdScript, type AdPlace } from "./ads.js";

  let { place, class: className = "" }: { place: AdPlace; class?: string } = $props();
  const text = useText();
  const config = adConfig(PUBLIC_ADSENSE_CLIENT, {
    now: PUBLIC_ADSENSE_SLOT_NOW,
    list: PUBLIC_ADSENSE_SLOT_LIST,
    detail: PUBLIC_ADSENSE_SLOT_DETAIL
  });
  const slot = $derived(config?.slots[place]);
  let unit = $state<HTMLElement>();

  onMount(() => {
    if (isAdFree()) {
      // The perk can end while the page is open.
      const perk = new MutationObserver(() => {
        if (isAdFree()) return;
        perk.disconnect();
        fill();
      });
      perk.observe(document.documentElement, { attributeFilter: ["data-ad-free"] });
      return () => perk.disconnect();
    }
    fill();
  });

  const fill = (): void => {
    if (!config || !slot || !unit || unit.offsetWidth === 0) return;
    loadAdScript(config.client);
    const queue = ((window as { adsbygoogle?: unknown[] }).adsbygoogle ??= []);
    try {
      queue.push({});
    } catch {
      // A unit AdSense refuses stays empty and collapses.
    }
  };
</script>

{#if config && slot}
  <div
    class={[
      "flex flex-col gap-1 [html[data-ad-free]_&]:hidden has-[ins[data-ad-status=unfilled]]:hidden",
      className
    ]}
  >
    <div class="flex items-center justify-between text-[11px] text-muted">
      <span>{text().t("ads.label")}</span>
      <a href="/support" class="flex min-h-6 items-center gap-1 font-bold hover:text-hi"
        >{text().t("ads.remove")}<span aria-hidden="true">›</span></a
      >
    </div>
    <div class="min-h-[100px] overflow-hidden border border-line bg-surf">
      <ins
        bind:this={unit}
        class="adsbygoogle block"
        data-ad-client={config.client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      ></ins>
    </div>
  </div>
{/if}
