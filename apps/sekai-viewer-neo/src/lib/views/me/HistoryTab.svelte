<script lang="ts">
  // Me › History: the story to continue, the last Find and what the visitor opened lately.
  import type { Region } from "@platform/sekai-domain";
  import Section from "#lib/components/content/Section.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { formatDateTime } from "#lib/format.js";
  import LayerLink from "../LayerLink.svelte";
  import { continueReading, storyHref } from "./me-data.js";
  import StoryLabel from "./StoryLabel.svelte";

  let { region }: { region: Region } = $props();
  const text = useText();

  const reading = $derived(continueReading(local.data.reading));
  const kinds: Record<string, { labelKey: string }> = {
    card: { labelKey: "layer.card" },
    event: { labelKey: "layer.event" },
    song: { labelKey: "layer.song" },
    gacha: { labelKey: "layer.gacha" },
    virtualLive: { labelKey: "layer.virtualLive" }
  };
  const when = (time: number): string => formatDateTime(time, text().locale);

  const empty = $derived(!reading && !local.data.lastFind && local.data.viewed.length === 0);
</script>

{#if empty}
  <p class="lanes border border-dashed border-line2 bg-surf px-4 py-8 text-sm text-muted">
    {text().t("me.history.empty")}
  </p>
{:else}
  <div class="flex flex-col gap-5">
    {#if reading || local.data.lastFind}
      <Section title={text().t("me.history.continue")}>
        <ul class="flex flex-col gap-px border border-line bg-line">
          {#if reading}
            <li>
              <LayerLink
                href={storyHref(region, reading.key)}
                class="flex min-h-16 flex-col justify-center gap-1.5 bg-surf px-3 py-2 hover:text-hi"
              >
                <span class="flex items-center gap-3">
                  <span class="min-w-0 flex-1 truncate font-bold">
                    {text().t("me.history.continueReading")} ·
                    <StoryLabel key={reading.key} title={reading.progress.title} />
                  </span>
                  <span class="font-mono text-xs text-muted">{reading.percent}%</span>
                </span>
                <span class="relative h-1 bg-line" aria-hidden="true">
                  <span class="absolute inset-y-0 left-0 bg-hi" style:width="{reading.percent}%"
                  ></span>
                </span>
              </LayerLink>
            </li>
          {/if}
          {#if local.data.lastFind}
            {@const find = local.data.lastFind}
            <li>
              <a
                href={`/library${find.query ? `?${find.query.replace(/^\?/, "")}` : ""}`}
                class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
              >
                <span class="min-w-0 flex-1 truncate font-bold"
                  >{text().f("me.history.lastFind", { query: find.label })}</span
                >
                <span aria-hidden="true">›</span>
              </a>
            </li>
          {/if}
        </ul>
      </Section>
    {/if}

    {#if local.data.viewed.length > 0}
      <Section title={text().t("me.history.viewed")} meta={String(local.data.viewed.length)}>
        <ul class="flex flex-col gap-px border border-line bg-line">
          {#each local.data.viewed as item (item.href)}
            <li>
              <LayerLink
                href={item.href}
                class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
              >
                <span class="w-20 shrink-0 text-xs text-muted"
                  >{text().t(kinds[item.kind]?.labelKey ?? "layer.card")}</span
                >
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate font-bold">{item.title || "—"}</span>
                  <span class="font-mono text-[11px] text-muted">{when(item.at)}</span>
                </span>
                <span aria-hidden="true">›</span>
              </LayerLink>
            </li>
          {/each}
        </ul>
      </Section>
    {/if}
  </div>
{/if}
