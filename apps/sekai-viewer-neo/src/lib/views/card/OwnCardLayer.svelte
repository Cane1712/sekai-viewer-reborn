<script lang="ts">
  // The owned sheet (DESIGN.md › Local data): Owned on a card the visitor does not own yet
  // asks for their copy (level, training, master rank, skill level, side stories) and adds it
  // on Save; on a card they own it asks first whether to remove it or adjust the copy.
  import type { Region } from "@platform/sekai-domain";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { closeTopLayer, closeTopLayerThen } from "#lib/layers/controller.js";
  import { assumedDetail, fitDetail, type CardDetailInput } from "#lib/local/card-detail.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import { viewHref } from "#lib/prefs/view-url.js";
  import type { CardOwnInfo } from "#lib/server/loaders/cards.js";
  import CardDetailEditor from "./CardDetailEditor.svelte";

  let { region, cardId }: { region: Region; cardId: number } = $props();
  const text = useText();
  const account = $derived(local.account(region));

  let info = $state<CardOwnInfo | null>(null);
  let failed = $state(false);
  $effect(() => {
    let live = true;
    info = null;
    failed = false;
    fetch(viewHref(`/api/card/${region}/${cardId}/own`), {
      headers: { accept: "application/json" }
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        const value = (await response.json()) as CardOwnInfo;
        if (live) info = value;
      })
      .catch(() => {
        if (live) failed = true;
      });
    return () => {
      live = false;
    };
  });

  // An owned card asks first; Adjust switches to the editor.
  let mode = $derived<"ask" | "edit">(account.isOwned(cardId) ? "ask" : "edit");
  const adding = $derived(!account.isOwned(cardId));

  let detail = $derived<CardDetailInput | null>(
    info ? fitDetail(account.cardDetail(cardId) ?? assumedDetail(info.range), info.range) : null
  );
  const change = (next: Partial<CardDetailInput>): void => {
    if (info && detail) detail = fitDetail({ ...detail, ...next }, info.range);
  };

  const summary = $derived.by(() => {
    if (!info || !detail) return "";
    const { range } = info;
    return [
      text().f("card.levelShort", { level: detail.level }),
      range.trainable ? text().t(detail.trained ? "card.trained" : "card.untrained") : null,
      range.stories > 0
        ? text().f("card.storiesShort", { read: detail.sideStories, total: range.stories })
        : null,
      text().f("card.masterRankShort", { rank: detail.masterRank })
    ]
      .filter(Boolean)
      .join(" · ");
  });

  // The change lands once the sheet has closed, so the add-server sheet it may open stacks on
  // what was under this one.
  const save = (): void => {
    if (!detail) return;
    const copy = detail;
    const target = account;
    const add = adding;
    closeTopLayerThen(() => {
      target.setCardDetail(cardId, copy);
      if (add) target.toggleOwned(cardId);
    });
  };
  const remove = (): void => {
    const target = account;
    closeTopLayerThen(() => {
      if (target.isOwned(cardId)) target.toggleOwned(cardId);
    });
  };

  const primary = "chamfer press min-h-11 bg-brand px-5 text-sm font-black text-brand-fg";
  const secondary =
    "chamfer press min-h-11 bg-surf px-5 text-sm font-bold text-fg ring-1 ring-line2 ring-inset hover:text-hi";
</script>

<div data-reveal class="flex flex-col gap-4 p-4 pb-8 lg:p-5">
  {#if info && detail}
    <div class="flex items-center gap-3">
      <CardThumb
        card={info.card}
        {region}
        trained={detail.trained}
        marks={{ level: detail.level, masterRank: detail.masterRank }}
        class="w-14 shrink-0"
      />
      <div class="flex min-w-0 flex-col gap-0.5">
        <p class="truncate font-bold">{info.card.prefix}</p>
        {#if mode === "ask"}<p class="font-mono text-xs text-muted">{summary}</p>{/if}
      </div>
    </div>
    {#if mode === "ask"}
      <div class="flex flex-wrap gap-2">
        <button type="button" class={primary} use:hit onclick={() => (mode = "edit")}
          >{text().t("card.own.adjust")}</button
        >
        <button type="button" class={secondary} use:hit onclick={remove}
          >{text().t("card.own.remove")}</button
        >
      </div>
    {:else}
      <CardDetailEditor range={info.range} stories={info.stories} {detail} onchange={change} />
      <div class="flex flex-wrap gap-2">
        <button type="button" class={primary} use:hit onclick={save}
          >{text().t(adding ? "card.own.add" : "card.own.save")}</button
        >
        <button type="button" class={secondary} use:hit onclick={closeTopLayer}
          >{text().t("card.own.cancel")}</button
        >
      </div>
    {/if}
  {:else if failed}
    <p class="text-sm" role="status">{text().t("layer.failed")}</p>
  {:else}
    <div class="h-48 bg-line/40" aria-hidden="true"></div>
  {/if}
</div>
