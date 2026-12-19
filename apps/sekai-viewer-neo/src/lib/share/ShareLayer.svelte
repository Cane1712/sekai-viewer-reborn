<script lang="ts">
  // The share sheet (DESIGN.md › Layers): the item, its link with Copy, the sites that take a
  // link (each opens its own share page in a new tab), mail, the system sheet where the device
  // has one, and a QR code of the link drawn here.
  import blueskyIcon from "@iconify-icons/simple-icons/bluesky";
  import facebookIcon from "@iconify-icons/simple-icons/facebook";
  import lineIcon from "@iconify-icons/simple-icons/line";
  import redditIcon from "@iconify-icons/simple-icons/reddit";
  import weiboIcon from "@iconify-icons/simple-icons/sinaweibo";
  import xIcon from "@iconify-icons/simple-icons/x";
  import emailIcon from "@iconify-icons/mdi/email-outline";
  import moreIcon from "@iconify-icons/mdi/dots-horizontal";
  import type { IconifyIcon } from "@iconify/svelte";
  import { encode } from "uqr";
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import type { ShareState } from "./share-state.js";
  import {
    shareMailUrl,
    shareTargetNames,
    shareTargetsFor,
    shareTargetUrl,
    type ShareTarget
  } from "./share-targets.js";

  let { share }: { share: ShareState } = $props();
  const text = useText();

  const icons: Record<ShareTarget, IconifyIcon> = {
    x: xIcon,
    line: lineIcon,
    facebook: facebookIcon,
    reddit: redditIcon,
    bluesky: blueskyIcon,
    weibo: weiboIcon
  };
  const targets = $derived(shareTargetsFor(prefs.current.region));

  let imageFailed = $state(false);

  let copied: "idle" | "done" | "failed" = $state("idle");
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(share.url);
      copied = "done";
    } catch {
      copied = "failed";
    }
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copied = "idle"), 2000);
  };
  $effect(() => () => clearTimeout(copyTimer));

  // The system sheet, where the device has one. Layers come from the history state, so this
  // only renders in the browser.
  const canShare = $derived(
    typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      (navigator.canShare?.({ title: share.title, url: share.url }) ?? true)
  );
  const more = (): void => {
    void navigator.share({ title: share.title, url: share.url }).catch(() => {});
  };

  // The QR code as one path of unit squares, dark on white (scanners need that contrast).
  const qr = $derived.by(() => {
    const { size, data } = encode(share.url, { ecc: "M", border: 0 });
    let path = "";
    data.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) path += `M${x} ${y}h1v1h-1z`;
      })
    );
    return { size, path };
  });

  const tile =
    "press flex min-h-16 flex-col items-center justify-center gap-1 border border-line bg-surf px-1 text-xs font-bold hover:text-hi";
</script>

<div class="flex flex-col gap-4 px-4 pt-4 pb-8">
  <div class="flex min-w-0 items-center gap-3">
    {#if share.image && !imageFailed}
      <img
        src={share.image}
        alt=""
        class="size-14 shrink-0 border border-line object-cover"
        onerror={() => (imageFailed = true)}
      />
    {/if}
    <p class="line-clamp-2 min-w-0 font-bold">{share.title}</p>
  </div>

  <div class="flex gap-2">
    <input
      type="text"
      readonly
      value={share.url}
      aria-label={text().t("share.link")}
      class="min-h-11 min-w-0 flex-1 border border-line2 bg-bg px-3 font-mono text-xs"
      onfocus={(event) => event.currentTarget.select()}
    />
    <button
      type="button"
      class="chamfer press min-h-11 shrink-0 bg-brand px-4 text-sm font-bold text-brand-fg"
      use:hit
      onclick={() => void copy()}
    >
      {text().t(
        copied === "done" ? "share.copied" : copied === "failed" ? "share.copyFailed" : "share.copy"
      )}
    </button>
    <span class="sr-only" aria-live="polite"
      >{copied === "done"
        ? text().t("share.copied")
        : copied === "failed"
          ? text().t("share.copyFailed")
          : ""}</span
    >
  </div>

  <ul class="grid grid-cols-4 gap-2">
    {#each targets as target (target)}
      <li>
        <a
          class={tile}
          href={shareTargetUrl(target, share.title, share.url)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon icon={icons[target]} size={22} />{shareTargetNames[target]}
        </a>
      </li>
    {/each}
    <li>
      <a class={tile} href={shareMailUrl(share.title, share.url)}>
        <Icon icon={emailIcon} size={22} />{text().t("share.email")}
      </a>
    </li>
    {#if canShare}
      <li>
        <button type="button" class="{tile} w-full" onclick={more}>
          <Icon icon={moreIcon} size={22} />{text().t("share.more")}
        </button>
      </li>
    {/if}
  </ul>

  <svg
    class="mx-auto size-44 bg-white p-3"
    viewBox="0 0 {qr.size} {qr.size}"
    shape-rendering="crispEdges"
    role="img"
    aria-label={text().t("share.qr")}
  >
    <path d={qr.path} fill="#000" />
  </svg>
</div>
