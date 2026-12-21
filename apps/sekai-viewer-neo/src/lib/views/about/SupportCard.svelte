<script lang="ts">
  // Asking for support in the brand color (DESIGN.md › Support): `band` tops Now, one line and
  // the donation buttons, × hides it on this device for 30 days (`data-support-hidden`, set
  // before first paint by src/app.html); `settings` tops Settings, the title leading to /support.
  // Without donation links set, one button leads to /support.
  import { PUBLIC_KOFI_URL, PUBLIC_PATREON_URL } from "$app/env/public";
  import close from "@iconify-icons/mdi/close";
  import coffee from "@iconify-icons/mdi/coffee";
  import heart from "@iconify-icons/mdi/heart";
  import patreon from "@iconify-icons/mdi/patreon";
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { donationLinks, SUPPORT_HIDDEN_KEY, supportHiddenUntil } from "#lib/support-links.js";

  let { variant }: { variant: "band" | "settings" } = $props();
  const text = useText();
  const links = donationLinks(PUBLIC_PATREON_URL, PUBLIC_KOFI_URL);
  const icons = { Patreon: patreon, "Ko-fi": coffee } as const;
  const buttonClass =
    "chamfer press flex min-h-11 items-center gap-2 bg-bg px-3 text-sm font-black text-fg hover:text-hi";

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
    "chamfer flex flex-wrap items-center gap-x-4 gap-y-3 bg-brand p-3 text-brand-fg lg:px-4",
    variant === "band" && "[html[data-support-hidden]_&]:hidden"
  ]}
>
  <div class="flex min-w-0 flex-1 basis-56 items-center gap-3">
    <Icon icon={heart} size={24} class="shrink-0" />
    {#if variant === "settings"}
      <a href="/support" class="flex min-h-11 flex-1 items-center gap-2 text-[15px] font-black"
        >{text().t("support.title")}<span class="ml-auto" aria-hidden="true">›</span></a
      >
    {:else}
      <p class="text-[15px] font-black">{text().t("support.band")}</p>
    {/if}
  </div>
  <div class="flex flex-wrap items-center gap-2">
    {#each links as link (link.site)}
      <a href={link.href} target="_blank" rel="noopener noreferrer" class={buttonClass} use:hit>
        <Icon icon={icons[link.site]} size={18} />{link.site}<span class="sr-only">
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
        class="press grid size-11 place-items-center hover:bg-bg/15"
        aria-label={text().t("support.band.hide")}
        title={text().t("support.band.hide")}
        onclick={hide}
      >
        <Icon icon={close} size={20} />
      </button>
    {/if}
  </div>
</aside>
