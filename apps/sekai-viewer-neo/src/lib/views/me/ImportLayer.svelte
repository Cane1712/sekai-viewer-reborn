<script lang="ts">
  // The bulk-add layer (spec III.9): marks many cards owned at once by unit and rarity, and
  // restores a backup file.
  import { unitCodes, unitMembers, type UnitCode } from "@platform/sekai-domain";
  import { tick } from "svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { characterName, rarityName, unitName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import { restoreBackup } from "#lib/local/backup.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import { pageUrl } from "#lib/layers/controller.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { readRegionQuery, readsRegionQuery } from "#lib/view-query.js";
  import { useCardIndex } from "./me-api.svelte.js";
  import { matchCards } from "./me-data.js";

  // The server of the page under the layer (Me's `?region=`, which a shared link may set), else
  // the chosen one: the cards go to the account that page shows.
  const region = $derived.by(() => {
    const url = pageUrl();
    return readsRegionQuery(url.pathname)
      ? readRegionQuery(url.searchParams)
      : prefs.current.region;
  });
  const account = $derived(local.account(region));

  const text = useText();
  const index = useCardIndex(() => region);

  const rarities = ["rarity_4", "rarity_3", "rarity_2", "rarity_1", "rarity_birthday"] as const;

  let units = $state<UnitCode[]>([]);
  let chosenRarities = $state<string[]>(["rarity_4"]);
  let excluded = $state<number[]>([]);
  let added = $state<number | null>(null);

  const toggleIn = <T,>(list: readonly T[], value: T): T[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  const members = $derived(units.flatMap((unit) => unitMembers[unit]));
  const matches = $derived(
    matchCards(index.cards ?? [], {
      units,
      rarities: chosenRarities,
      excluded,
      releasedBy: prefs.current.showUnreleased ? null : Date.now()
    })
  );
  const owned = $derived(new Set(account.data.owned));
  const fresh = $derived(matches.filter((card) => !owned.has(card.id)));

  const add = (): void => {
    added = account.addOwned(fresh.map((card) => card.id));
  };

  // ---- restore from a backup ----
  let restore = $state<"idle" | "done" | "invalid">("idle");
  let dragging = $state(false);
  let fileInput = $state<HTMLInputElement>();

  const readFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    // Back to idle first, so restoring the same file again shows its result again.
    restore = "idle";
    await tick();
    restore = restoreBackup(await file.text()) ? "done" : "invalid";
  };
  const ondrop = (event: DragEvent): void => {
    event.preventDefault();
    dragging = false;
    void readFile(event.dataTransfer?.files[0]);
  };
</script>

<div data-reveal class="flex flex-col gap-6 p-4 lg:p-5">
  <Section title={text().t("me.import.byCondition")}>
    <div class="flex flex-col gap-4 border border-line bg-surf p-3">
      <fieldset class="flex flex-col gap-2">
        <legend class="mb-2 text-xs font-bold text-muted">{text().t("me.import.units")}</legend>
        <div class="flex gap-1.5">
          {#each unitCodes as unit (unit)}
            <Chip
              pressed={units.includes(unit)}
              label={unitName(text(), unit)}
              title={unitName(text(), unit)}
              iconOnly
              onclick={() => {
                units = toggleIn(units, unit);
                added = null;
              }}><UnitIcon {unit} size={26} decorative /></Chip
            >
          {/each}
        </div>
      </fieldset>

      <fieldset class="flex flex-col gap-2">
        <legend class="mb-2 text-xs font-bold text-muted">{text().t("me.import.rarity")}</legend>
        <div class="flex flex-wrap gap-2">
          {#each rarities as rarity (rarity)}
            <Chip
              pressed={chosenRarities.includes(rarity)}
              onclick={() => {
                chosenRarities = toggleIn(chosenRarities, rarity);
                added = null;
              }}>{rarityName(text(), rarity)}</Chip
            >
          {/each}
        </div>
      </fieldset>

      {#if members.length > 0}
        <fieldset class="flex flex-col gap-2">
          <legend class="mb-2 text-xs font-bold text-muted">
            {text().t("me.import.characters")}
          </legend>
          <div class="flex flex-wrap gap-2">
            {#each members as id (id)}
              {@const out = excluded.includes(id)}
              <button
                type="button"
                class={["press rounded-full", out && "opacity-35"]}
                aria-pressed={!out}
                aria-label={characterName(text(), id)}
                title={characterName(text(), id)}
                use:hit
                onclick={() => {
                  excluded = toggleIn(excluded, id);
                  added = null;
                }}
              >
                <CharAvatar {id} size={40} />
              </button>
            {/each}
          </div>
        </fieldset>
      {/if}

      <div class="flex flex-col gap-2 border-t border-line pt-3">
        {#if index.failed}
          <p class="text-sm text-muted">{text().t("layer.failed")}</p>
        {:else if index.cards === null}
          <p class="text-sm text-muted">{text().t("me.import.loading")}</p>
        {:else}
          <p class="flex items-center gap-2 text-sm">
            <span class="flex-1"
              >{text().f("me.import.summary", {
                matches: matches.length,
                owned: matches.length - fresh.length
              })}</span
            >
            {#if fresh.length > 0}<span class="font-mono font-bold text-hi">+{fresh.length}</span
              >{/if}
          </p>
          <button
            type="button"
            class={[
              "chamfer press min-h-11 px-4 text-sm font-bold",
              fresh.length > 0 ? "bg-brand text-brand-fg" : "pointer-events-none bg-line text-muted"
            ]}
            disabled={fresh.length === 0}
            use:hit
            onclick={add}
          >
            {fresh.length > 0
              ? text().f("me.import.add", { count: fresh.length })
              : text().t("me.import.nothing")}
          </button>
          <p class="text-xs text-muted" role="status">
            {#if added !== null}{text().f("me.import.added", { count: added })}{/if}
          </p>
        {/if}
      </div>
    </div>
  </Section>

  <Section title={text().t("me.import.restore")}>
    <div
      class={[
        "flex flex-col gap-3 border border-dashed p-4",
        dragging ? "border-hi bg-surf" : "border-line2 bg-surf"
      ]}
      role="group"
      aria-label={text().t("me.import.restore")}
      ondragover={(event) => {
        event.preventDefault();
        dragging = true;
      }}
      ondragleave={() => (dragging = false)}
      {ondrop}
    >
      <p class="text-sm">{text().t("me.import.restoreHint")}</p>
      <div class="flex items-center gap-3">
        <button
          type="button"
          class="chamfer press min-h-10 bg-surf px-4 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
          use:hit
          onclick={() => fileInput?.click()}>{text().t("me.import.choose")}</button
        >
        <span class="hidden text-xs text-muted lg:inline">{text().t("me.import.drop")}</span>
      </div>
      <input
        bind:this={fileInput}
        type="file"
        accept="application/json,.json"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        onchange={(event) => void readFile(event.currentTarget.files?.[0])}
      />
      {#if restore !== "idle"}
        <p class={["text-xs font-bold", restore === "done" ? "text-hi" : "text-fg"]} role="status">
          {restore === "done" ? text().t("me.import.restored") : text().t("me.import.invalid")}
        </p>
      {/if}
    </div>
  </Section>
</div>
