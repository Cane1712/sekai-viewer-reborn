<script lang="ts">
  // Me › Compare: up to three cards side by side; ▲ marks the highest value of a row.
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import type { Region } from "@platform/sekai-domain";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { attrIcon, attrName, skillIcon, skillName } from "#lib/content-labels.js";
  import { formatDate, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { CompareCard } from "#lib/server/loaders/me.js";
  import LayerLink from "../LayerLink.svelte";
  import { loadCompare } from "./me-api.svelte.js";
  import { differs, highestIndex, thumbRegion } from "./me-data.js";

  let { region }: { region: Region } = $props();
  const text = useText();

  // Cards fetched so far, for one server: another server shows its own names.
  let loaded = $state<{ region: string; cards: CompareCard[]; tried: number[] }>({
    region: "",
    cards: [],
    tried: []
  });
  let loading = $state(false);
  let failed = $state(false);
  let onlyDifferences = $state(false);
  const have = $derived(loaded.region === region ? loaded.cards : []);
  const tried = $derived(loaded.region === region ? loaded.tried : []);

  $effect(() => {
    const ids = [...local.data.compare];
    const current = region;
    const kept = have;
    const before = tried;
    const missing = ids.filter((id) => !before.includes(id));
    if (missing.length === 0) return;
    let live = true;
    loading = true;
    failed = false;
    loadCompare(current, missing).then(
      (cards) => {
        if (!live) return;
        loaded = { region: current, cards: [...kept, ...cards], tried: [...before, ...missing] };
        loading = false;
      },
      () => {
        if (!live) return;
        failed = true;
        loading = false;
      }
    );
    return () => {
      live = false;
    };
  });

  const cards = $derived(
    local.data.compare
      .map((id) => have.find((card) => card.id === id))
      .filter((card): card is CompareCard => card !== undefined)
  );

  type Row = {
    readonly labelKey: string;
    readonly values: readonly (number | null)[] | null;
    readonly texts: readonly string[];
    /** The game's icon leading each cell (skill, attribute); phones show it alone. */
    readonly icons?: readonly (string | null)[];
  };

  const numberRow = (labelKey: string, values: (number | null)[]): Row => ({
    labelKey,
    values,
    texts: values.map((value) => formatNumber(value, text().locale))
  });

  const rows = $derived.by((): Row[] => {
    const all: Row[] = [
      numberRow(
        "me.compare.power",
        cards.map((card) => card.max?.total ?? null)
      ),
      numberRow(
        "me.compare.performance",
        cards.map((card) => card.max?.performance ?? null)
      ),
      numberRow(
        "me.compare.technique",
        cards.map((card) => card.max?.technique ?? null)
      ),
      numberRow(
        "me.compare.stamina",
        cards.map((card) => card.max?.stamina ?? null)
      ),
      {
        labelKey: "me.compare.skill",
        values: null,
        texts: cards.map((card) => skillName(text(), card.skillKind)),
        icons: cards.map((card) => skillIcon(card.skillKind))
      },
      {
        labelKey: "me.compare.attribute",
        values: null,
        texts: cards.map((card) => attrName(text(), card.attr)),
        icons: cards.map((card) => attrIcon(card.attr))
      },
      {
        labelKey: "me.compare.debut",
        values: null,
        texts: cards.map((card) => formatDate(card.releaseAt, text().locale))
      }
    ];
    return onlyDifferences && cards.length > 1 ? all.filter((row) => differs(row.texts)) : all;
  });

  const columns = $derived(`5.5rem repeat(${Math.max(1, cards.length)}, minmax(0, 1fr))`);
</script>

<div class="flex flex-col gap-3">
  {#if local.data.compare.length === 0}
    <p class="lanes border border-dashed border-line2 bg-surf px-4 py-8 text-sm text-muted">
      {text().t("me.compare.empty")}
    </p>
  {:else if failed && cards.length === 0}
    <p class="border border-line bg-surf px-4 py-6 text-sm text-muted">
      {text().t("layer.failed")}
    </p>
  {:else}
    <div class="flex flex-wrap items-center gap-2">
      <Chip pressed={onlyDifferences} onclick={() => (onlyDifferences = !onlyDifferences)}>
        {text().t("me.compare.onlyDifferences")}
      </Chip>
      <Chip onclick={() => local.clearCompare()}>{text().t("me.compare.clear")}</Chip>
    </div>
    {#if loading && cards.length === 0}
      <div class="h-64 animate-pulse border border-line bg-line" aria-hidden="true"></div>
    {:else}
      <div
        class="grid gap-px border border-line bg-line text-sm"
        style:grid-template-columns={columns}
        role="table"
        aria-label={text().t("me.tab.compare")}
      >
        <div class="contents" role="row">
          <span class="bg-surf" role="columnheader"></span>
          {#each cards as card (card.id)}
            <div class="flex min-w-0 flex-col gap-1.5 bg-surf p-2" role="columnheader">
              <LayerLink href={`/card/${region}/${card.id}`} class="block w-16" title={card.prefix}>
                <CardThumb {card} region={thumbRegion} alt={card.prefix} />
              </LayerLink>
              <span class="line-clamp-2 text-xs font-bold">{card.prefix}</span>
              {#if card.characterId}<CharacterTag
                  id={card.characterId}
                  size={16}
                  class="text-[11px] text-muted"
                />{/if}
              <button
                type="button"
                class="self-start text-[11px] font-bold text-hi hover:underline"
                onclick={() => local.toggleCompare(card.id)}>{text().t("me.compare.remove")}</button
              >
            </div>
          {/each}
        </div>
        {#each rows as row (row.labelKey)}
          {@const best = row.values ? highestIndex(row.values) : null}
          <div class="contents" role="row">
            <span class="bg-surf p-2 text-xs text-muted" role="rowheader"
              >{text().t(row.labelKey)}</span
            >
            {#each row.texts as value, index (index)}
              <span
                class={[
                  "min-w-0 truncate bg-surf p-2",
                  row.values && "font-mono",
                  best === index && "font-black text-hi"
                ]}
                role="cell"
              >
                {#if best === index}<span aria-label={text().t("me.compare.highest")}>▲</span>
                {/if}{#if row.icons?.[index]}<img
                    src={row.icons[index]}
                    alt={value}
                    title={value}
                    width="16"
                    height="16"
                    class="mr-1 inline-block align-[-3px]"
                  /><span class="max-sm:sr-only">{value}</span>{:else}{value}{/if}
              </span>
            {/each}
          </div>
        {/each}
      </div>
      <p class="text-xs text-muted">{text().t("me.compare.note")}</p>
    {/if}
  {/if}
</div>
