<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  // The player page (`/player`, DESIGN.md › Player): what plays, with its version, position and
  // controls, then the queue to reorder, trim or jump in. The server renders it empty; the
  // queue is the visitor's own (this device) and shows once it is read.
  import Button from "#lib/components/content/Button.svelte";
  import chevronDown from "@iconify-icons/mdi/chevron-down";
  import chevronUp from "@iconify-icons/mdi/chevron-up";
  import closeIcon from "@iconify-icons/mdi/close";
  import pauseIcon from "@iconify-icons/mdi/pause";
  import playIcon from "@iconify-icons/mdi/play";
  import repeatIcon from "@iconify-icons/mdi/repeat";
  import repeatOnce from "@iconify-icons/mdi/repeat-once";
  import shuffleIcon from "@iconify-icons/mdi/shuffle-variant";
  import skipNext from "@iconify-icons/mdi/skip-next";
  import skipPrevious from "@iconify-icons/mdi/skip-previous";
  import Icon from "#lib/components/Icon.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { player } from "#lib/audio/player.svelte.js";
  import { nextIndex, previousIndex, trackLine } from "#lib/audio/queue.js";
  import SeekBar from "#lib/audio/SeekBar.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import LayerLink from "../LayerLink.svelte";

  const text = useText();

  const track = $derived(player.current);
  const items = $derived(player.state.items);
  const repeat = $derived(player.state.repeat);

  let failedArt = $state<readonly string[]>([]);
  const art = (src: string | null): string | null => (src && !failedArt.includes(src) ? src : null);
  const artFailed = (src: string | null): void => {
    if (src) failedArt = [...failedArt, src];
  };

  const iconButton =
    "press flex size-11 shrink-0 items-center justify-center hover:text-hi disabled:opacity-40";
</script>

<svelte:head
  ><title>{text().f("page.title", { page: text().t("player.title") })}</title></svelte:head
>

<div class="mx-auto flex w-full max-w-3xl flex-col gap-5 p-4 lg:p-5">
  {#if !player.loaded}
    <div class="lanes h-48 border border-line bg-surf" aria-busy="true"></div>
  {:else if track === null}
    <div class="lanes flex flex-col items-start gap-3 border border-line bg-surf p-5">
      <p class="text-sm text-muted" role="status">{text().t("player.empty")}</p>
      <Button href="/library?cat=songs" variant="primary" size="lg"
        >{text().t("player.browseSongs")}</Button
      >
    </div>
  {:else}
    <section
      class="flex flex-col gap-4 border border-line bg-surf p-4 sm:flex-row sm:items-start"
      aria-label={text().t("player.nowPlaying")}
    >
      <div
        class="lanes aspect-square w-full max-w-60 shrink-0 self-center overflow-hidden border border-line bg-bg sm:w-48 sm:self-start"
      >
        {#if art(track.artwork)}
          <img
            src={track.artwork}
            alt=""
            class="size-full object-cover"
            onerror={() => artFailed(track.artwork)}
          />
        {/if}
      </div>
      <div class="flex min-w-0 flex-1 flex-col gap-3">
        <div class="flex min-w-0 flex-col gap-0.5">
          <h2 class="text-xl/tight font-black wrap-break-word">
            {#if track.href}
              <LayerLink href={track.href} class="hover:text-hi">{track.title}</LayerLink>
            {:else}
              {track.title}
            {/if}
          </h2>
          <p class="text-xs text-muted" role="status">
            {player.failed ? text().t("player.failed") : (trackLine(track) ?? "")}
          </p>
        </div>
        {#if track.versions.length > 1}
          <div class="flex flex-wrap gap-1.5" role="group" aria-label={text().t("song.version")}>
            {#each track.versions as version (version.id)}
              <Chip
                pressed={version.id === track.version}
                onclick={() => player.setVersion(track.id, version.id)}>{version.label}</Chip
              >
            {/each}
          </div>
        {/if}
        <SeekBar time={player.time} total={player.duration} onseek={(at) => player.seek(at)} />
        <div class="flex items-center justify-between gap-1">
          <button
            type="button"
            class={[iconButton, player.state.shuffle && "text-hi"]}
            aria-label={text().t("player.shuffle")}
            aria-pressed={player.state.shuffle}
            onclick={() => player.setShuffle(!player.state.shuffle)}
          >
            <Icon icon={shuffleIcon} size={22} />
          </button>
          <div class="flex items-center gap-1">
            <button
              type="button"
              class={iconButton}
              aria-label={text().t("player.previous")}
              disabled={previousIndex(player.state) === null && player.time === 0}
              onclick={() => player.previous()}
            >
              <Icon icon={skipPrevious} size={26} />
            </button>
            <button
              type="button"
              class="chamfer press relative flex size-14 items-center justify-center overflow-hidden bg-brand text-brand-fg"
              aria-label={text().t(player.paused ? "player.play" : "player.pause")}
              aria-busy={player.buffering}
              use:hit
              onclick={() => player.toggle()}
            >
              <Icon icon={player.paused ? playIcon : pauseIcon} size={30} />
              {#if player.buffering}
                <span class="nav-progress absolute inset-x-0 bottom-0 h-0.75" aria-hidden="true"
                ></span>
              {/if}
            </button>
            <button
              type="button"
              class={iconButton}
              aria-label={text().t("player.next")}
              disabled={nextIndex(player.state, false) === null}
              onclick={() => player.next()}
            >
              <Icon icon={skipNext} size={26} />
            </button>
          </div>
          <button
            type="button"
            class={[iconButton, repeat !== "off" && "text-hi"]}
            aria-label={text().t(
              repeat === "one"
                ? "player.repeat.one"
                : repeat === "all"
                  ? "player.repeat.all"
                  : "player.repeat.off"
            )}
            onclick={() => player.cycleRepeat()}
          >
            <Icon icon={repeat === "one" ? repeatOnce : repeatIcon} size={22} />
          </button>
        </div>
      </div>
    </section>

    <Section
      title={text().t("player.queue")}
      meta={text().f("player.queueCount", { count: items.length })}
    >
      {#snippet action()}
        <button
          type="button"
          class="press min-h-10 px-2 text-sm font-bold text-muted hover:text-hi"
          onclick={() => player.clear()}>{text().t("player.clear")}</button
        >
      {/snippet}
      <RowList as="ol">
        {#each items as item, index (item.id)}
          {@const isCurrent = index === player.state.index}
          <li
            class={[
              "flex items-center gap-1 bg-surf pr-1",
              isCurrent ? "border-l-3 border-hi" : "border-l-3 border-transparent"
            ]}
          >
            <button
              type="button"
              class="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 py-1.5 pl-2 text-left hover:text-hi"
              aria-current={isCurrent ? "true" : undefined}
              onclick={() => player.jump(index)}
            >
              <span class="w-6 shrink-0 text-right font-mono text-xs text-muted"
                >{isCurrent ? "▶" : index + 1}</span
              >
              <span class="lanes size-9 shrink-0 overflow-hidden border border-line bg-bg">
                {#if art(item.artwork)}
                  <img
                    src={item.artwork}
                    alt=""
                    class="size-full object-cover"
                    loading="lazy"
                    onerror={() => artFailed(item.artwork)}
                  />
                {/if}
              </span>
              <span class="flex min-w-0 flex-col">
                <span class={["truncate text-sm", isCurrent ? "font-black" : "font-bold"]}
                  >{item.title}</span
                >
                {#if trackLine(item)}
                  <span class="truncate text-xs text-muted">{trackLine(item)}</span>
                {/if}
              </span>
            </button>
            <button
              type="button"
              class="press flex size-10 shrink-0 items-center justify-center hover:text-hi disabled:opacity-30"
              aria-label={text().f("player.moveUp", { title: item.title })}
              disabled={index === 0}
              onclick={() => player.move(index, index - 1)}
            >
              <Icon icon={chevronUp} />
            </button>
            <button
              type="button"
              class="press flex size-10 shrink-0 items-center justify-center hover:text-hi disabled:opacity-30"
              aria-label={text().f("player.moveDown", { title: item.title })}
              disabled={index === items.length - 1}
              onclick={() => player.move(index, index + 1)}
            >
              <Icon icon={chevronDown} />
            </button>
            <button
              type="button"
              class="press flex size-10 shrink-0 items-center justify-center hover:text-hi"
              aria-label={text().f("player.remove", { title: item.title })}
              onclick={() => player.remove(index)}
            >
              <Icon icon={closeIcon} />
            </button>
          </li>
        {/each}
      </RowList>
    </Section>
  {/if}
</div>
