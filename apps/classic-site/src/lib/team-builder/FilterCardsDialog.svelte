<script lang="ts">
  import { Dialog, Select } from "@platform/ui-classic";
  import { contentTransText } from "#classic/content-translation.js";
  import {
    currentContentTransMode,
    lookupPageContentTranslation
  } from "#classic/content-translation.svelte.js";
  import { cardStaticUrl } from "./assets.js";
  import CardThumb from "./CardThumb.svelte";
  import { rarityNumber } from "./team-calc.js";
  import type { TeamBuilderData } from "./client.js";
  import type { TeamBuilderIndex, TeamBuilderIndexCard } from "./types.js";

  type Props = {
    open: boolean;
    data: TeamBuilderData;
    selectedIds: readonly number[];
    uiLocale: string;
    t: (key: string) => string;
    onselect: (card: TeamBuilderIndexCard) => void;
    onclose: () => void;
  };

  let { open = $bindable(), data, selectedIds, uiLocale, t, onselect, onclose }: Props = $props();

  const ATTRS = ["cute", "mysterious", "cool", "happy", "pure"] as const;
  const SKILLS = [
    "score_up",
    "judgment_up",
    "life_recovery",
    "perfect_score_up",
    "life_score_up"
  ] as const;
  const FAMILY_NAME_FIRST = ["zh-CN", "zh-TW", "ko", "ja", "id", "ms"];

  let index = $state<TeamBuilderIndex | null>(null);
  let failed = $state(false);
  let characterId = $state("0");
  let rarity = $state("0");
  let attr = $state("all");
  let skill = $state("any");
  let filtered = $state<TeamBuilderIndexCard[]>([]);

  // Opening the dialog again, or the retry button, asks again after a failure.
  const load = async (): Promise<void> => {
    failed = false;
    try {
      index = await data.index();
    } catch {
      failed = true;
    }
  };

  $effect(() => {
    if (open && index === null) void load();
  });

  const nothingChosen = $derived(
    characterId === "0" && rarity === "0" && attr === "all" && skill === "any"
  );

  // Until the translation has loaded (or when it failed) the name takes the UI locale's order.
  const characterName = (character: TeamBuilderIndex["characters"][number]): string => {
    const mode = currentContentTransMode();
    if (mode === "original") return character.name;
    const translated = lookupPageContentTranslation(`character_name:${character.id}`);
    if (translated === undefined) {
      return FAMILY_NAME_FIRST.some((code) => uiLocale.startsWith(code))
        ? character.name
        : (character.nameEnglish ?? character.name);
    }
    return contentTransText(mode, character.name, translated);
  };

  const characterOptions = $derived([
    { value: "0", label: t("teamBuilder.filter.all") },
    ...(index?.characters ?? []).map((character) => ({
      value: String(character.id),
      label: characterName(character)
    }))
  ]);
  const rarityOptions = $derived([
    { value: "0", label: t("teamBuilder.filter.all") },
    ...[1, 2, 3, 4].map((stars) => ({
      value: String(stars),
      label: "★".repeat(stars),
      hideLabel: true,
      images: Array.from({ length: stars }, () => ({
        src: cardStaticUrl(`${stars >= 3 ? "rarity_star_afterTraining" : "rarity_star_normal"}.png`)
      }))
    }))
  ]);
  const attrOptions = $derived([
    { value: "all", label: t("teamBuilder.filter.all") },
    ...ATTRS.map((value) => ({
      value,
      label: t(`teamBuilder.attr.${value}`),
      hideLabel: true,
      images: [{ src: cardStaticUrl(`icon_attribute_${value}.png`) }]
    }))
  ]);
  const skillOptions = $derived([
    { value: "any", label: t("teamBuilder.filter.all") },
    ...SKILLS.map((value) => ({ value, label: t(`teamBuilder.skill.${value}`) }))
  ]);

  const search = (): void => {
    if (!index || nothingChosen) return;
    const skillIds = index.skills
      .filter((item) =>
        skill === "perfect_score_up"
          ? item.perfect
          : skill === "life_score_up"
            ? item.life
            : item.descriptionSpriteName === skill
      )
      .map((item) => item.id);
    const chara = Number(characterId);
    const stars = Number(rarity);
    filtered = index.cards.filter(
      (card) =>
        (stars > 0 ? rarityNumber(card.rarityType) === stars : true) &&
        (attr !== "all" ? card.attr === attr : true) &&
        (skillIds.length > 0 ? skillIds.includes(card.skillId) : true) &&
        (chara ? card.characterId === chara : true)
    );
  };
</script>

<Dialog bind:open {onclose} title={t("teamBuilder.addCardDialog.title")}>
  {#if failed}
    <div class="cv-alert cv-alert--error" role="alert">
      <div class="cv-alert__message">{t("teamBuilder.error.data")}</div>
      <div class="cv-alert__action">
        <button type="button" class="cv-button cv-button--small" onclick={() => void load()}
          >{t("shared.action.retry")}</button
        >
      </div>
    </div>
  {:else if index === null}
    <div class="flex justify-center py-6" role="status">
      <span class="cv-circular-progress">
        <svg viewBox="22 22 44 44"
          ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
        >
      </span>
      <span class="sr-only">{t("teamBuilder.loading")}</span>
    </div>
  {:else}
    <div class="flex flex-wrap items-center gap-2 pt-2">
      <div class="min-w-[200px]">
        <Select
          label={t("shared.game.character")}
          value={characterId}
          options={characterOptions}
          onchange={(value) => (characterId = value)}
          fullWidth
        />
      </div>
      <div class="min-w-[120px]">
        <Select
          label={t("shared.game.rarity")}
          value={rarity}
          options={rarityOptions}
          onchange={(value) => (rarity = value)}
          fullWidth
        />
      </div>
      <div class="min-w-[60px]">
        <Select
          label={t("shared.game.attribute")}
          value={attr}
          options={attrOptions}
          onchange={(value) => (attr = value)}
          fullWidth
        />
      </div>
      <div class="min-w-[200px]">
        <Select
          label={t("teamBuilder.skillName")}
          value={skill}
          options={skillOptions}
          onchange={(value) => (skill = value)}
          fullWidth
        />
      </div>
      <button
        type="button"
        class="cv-button cv-button--contained cv-button--primary"
        disabled={nothingChosen}
        onclick={search}>{t("teamBuilder.search")}</button
      >
    </div>
    <br />
    <ul class="grid grid-cols-3 gap-2 md:grid-cols-4 lg:grid-cols-6" role="list">
      {#each filtered as card (card.id)}
        {@const chosen = selectedIds.includes(card.id)}
        <li>
          <button
            type="button"
            class="team-builder-card-button"
            aria-pressed={chosen}
            onclick={() => onselect(card)}
          >
            <CardThumb {card} alt={`#${card.id}`} />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</Dialog>

<style>
  .team-builder-card-button {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: var(--cv-radius);
    background: none;
    cursor: pointer;
  }

  .team-builder-card-button:focus-visible {
    outline: 2px solid var(--cv-primary);
    outline-offset: 2px;
  }
</style>
