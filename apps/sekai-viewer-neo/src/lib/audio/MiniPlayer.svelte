<script lang="ts">
  // The mini-player (DESIGN.md › Player): while something is queued, a slim bar above the dock
  // on phones and the foot of the navigation column from lg. The track opens the player as a layer
  // (its page, `/player`, on a modified click). Hidden while the player is open.
  import pauseIcon from "@iconify-icons/mdi/pause";
  import playIcon from "@iconify-icons/mdi/play";
  import skipNext from "@iconify-icons/mdi/skip-next";
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { currentLayers, pageUrl } from "#lib/layers/controller.js";
  import LayerLink from "#lib/views/LayerLink.svelte";
  import { hit } from "#lib/motion/hit.js";
  import { player } from "./player.svelte.js";
  import { nextIndex, trackLine } from "./queue.js";

  const text = useText();

  const track = $derived(player.current);
  const shown = $derived(
    player.loaded &&
      track !== null &&
      pageUrl().pathname !== "/player" &&
      !currentLayers().some((entry) => entry.id === "player")
  );
  const ratio = $derived(player.duration > 0 ? Math.min(1, player.time / player.duration) : 0);

  // The page leaves room for the bar above the dock (`--player-space`, app.css).
  $effect(() => {
    const root = document.documentElement;
    root.toggleAttribute("data-player", shown);
    return () => root.removeAttribute("data-player");
  });

  let failedArt = $state<string | null>(null);
</script>

{#if shown && track}
  <section
    aria-label={text().t("player.label")}
    class="fixed inset-x-0 bottom-(--dock-height) z-30 h-(--player-space) border-t border-line bg-surf lg:inset-x-auto lg:bottom-0 lg:left-0 lg:h-auto lg:w-(--shell-left) lg:border-r"
  >
    <div class="absolute inset-x-0 top-0 h-0.5 bg-line" aria-hidden="true">
      {#if player.buffering}
        <div class="nav-progress h-full"></div>
      {:else}
        <div class="h-full origin-left bg-hi" style:transform={`scaleX(${ratio})`}></div>
      {/if}
    </div>
    <div
      class="flex h-full items-center gap-1 pr-1 pl-3 lg:flex-col lg:items-stretch lg:gap-1 lg:p-3"
    >
      <LayerLink
        href="/player"
        class="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 hover:text-hi"
        aria-label={text().f("player.open", { title: track.title })}
      >
        <span class="lanes size-9 shrink-0 overflow-hidden border border-line bg-bg">
          {#if track.artwork && failedArt !== track.artwork}
            <img
              src={track.artwork}
              alt=""
              class="size-full object-cover"
              onerror={() => (failedArt = track.artwork)}
            />
          {/if}
        </span>
        <span class="flex min-w-0 flex-col">
          <span class="truncate text-sm font-bold">{track.title}</span>
          <span class="truncate text-xs text-muted"
            >{player.failed ? text().t("player.failed") : (trackLine(track) ?? "")}</span
          >
        </span>
      </LayerLink>
      <div class="flex shrink-0 items-center lg:justify-end">
        <button
          type="button"
          class="press flex size-11 items-center justify-center hover:text-hi"
          aria-label={text().t(player.paused ? "player.play" : "player.pause")}
          aria-busy={player.buffering}
          use:hit
          onclick={() => player.toggle()}
        >
          <Icon icon={player.paused ? playIcon : pauseIcon} size={26} />
        </button>
        <button
          type="button"
          class="press flex size-11 items-center justify-center hover:text-hi disabled:opacity-40"
          aria-label={text().t("player.next")}
          disabled={nextIndex(player.state, false) === null}
          onclick={() => player.next()}
        >
          <Icon icon={skipNext} size={24} />
        </button>
      </div>
    </div>
  </section>
{/if}
