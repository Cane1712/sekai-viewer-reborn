<script lang="ts">
  // The profile tab: the character's art (beside the rest from lg, above it on phones), the name
  // in the server's language with its reading, the introduction, then the facts in two columns
  // and the self-introduction story. Values are the chosen server's own text; empty ones are
  // left out.
  import { characterColor, storyPath, type Region, type UnitCode } from "@platform/sekai-domain";
  import type { Snippet } from "svelte";
  import { unitLogo, unitName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { useText } from "#lib/i18n/context.js";
  import type {
    CharacterInfo,
    CharacterProfile,
    ProfileField
  } from "#lib/server/loaders/characters.js";
  import LayerLink from "../LayerLink.svelte";
  import ContentRow from "../library/ContentRow.svelte";

  let {
    id,
    region,
    name,
    unit,
    profile,
    character,
    birthdayLabel
  }: {
    id: number;
    region: Region;
    /** The name in the interface language, as the page's hero shows it. */
    name: string;
    unit: UnitCode | null;
    profile: CharacterProfile | null;
    character: CharacterInfo | null;
    /** The birthday in the interface language, when the profile's could be read. */
    birthdayLabel: string | null;
  } = $props();
  const text = useText();

  // In the order of the list.
  const fields: readonly { field: ProfileField; labelKey: string }[] = [
    { field: "birthday", labelKey: "characters.profile.birthday" },
    { field: "height", labelKey: "characters.profile.height" },
    { field: "school", labelKey: "characters.profile.school" },
    { field: "schoolYear", labelKey: "characters.profile.schoolYear" },
    { field: "characterVoice", labelKey: "characters.profile.characterVoice" },
    { field: "hobby", labelKey: "characters.profile.hobby" },
    { field: "specialSkill", labelKey: "characters.profile.specialSkill" },
    { field: "favoriteFood", labelKey: "characters.profile.favoriteFood" },
    { field: "hatedFood", labelKey: "characters.profile.hatedFood" },
    { field: "weak", labelKey: "characters.profile.weak" }
  ];

  const rows = $derived(
    profile
      ? fields.flatMap(({ field, labelKey }) => {
          const value = (field === "birthday" ? birthdayLabel : null) ?? profile[field];
          return value ? [{ field, labelKey, value }] : [];
        })
      : []
  );

  const color = $derived(characterColor(id));
  const supportUnits = $derived(character?.supportUnits ?? []);
  // The server's name is shown when it says more than the hero: a reading, another script.
  const squash = (value: string): string => value.replace(/\s+/g, "").toLowerCase();
  const nameParts = $derived(character?.name ?? []);
  const showName = $derived(
    nameParts.length > 0 &&
      (nameParts.some((part) => part.ruby !== null) ||
        squash(nameParts.map((part) => part.text).join("")) !== squash(name))
  );
  const englishName = $derived(character?.englishName ?? null);
  const introduction = $derived(profile?.introduction ?? null);

  // The art is left out when the image is missing.
  let failedArt = $state<number | null>(null);
</script>

{#snippet cell(label: string, value: Snippet, wide = false)}
  <div class={["flex min-w-0 flex-col gap-0.5 bg-surf px-3 py-2", wide && "col-span-2"]}>
    <dt class="text-xs text-muted">{label}</dt>
    <dd class="text-sm font-bold wrap-anywhere">{@render value()}</dd>
  </div>
{/snippet}

{#snippet unitMark(code: UnitCode, size: "lg" | "sm")}
  <LayerLink
    href={`/unit/${region}/${code}`}
    class="flex items-center justify-center transition-opacity hover:opacity-75 dark:bg-white dark:px-2 dark:py-1"
    title={unitName(text(), code)}
  >
    {#if unitLogo(code)}<img
        src={unitLogo(code)}
        alt={unitName(text(), code)}
        class={["w-auto max-w-full object-contain", size === "lg" ? "h-12" : "h-9"]}
      />{:else}{unitName(text(), code)}{/if}
  </LayerLink>
{/snippet}

{#snippet unitValue()}
  {#if unit}<div class="flex pt-1">{@render unitMark(unit, "lg")}</div>{/if}
{/snippet}

{#snippet supportValue()}
  <ul class="grid grid-cols-3 gap-x-3 gap-y-2 pt-1 sm:grid-cols-5">
    {#each supportUnits as code (code)}
      <li class="flex justify-center">{@render unitMark(code, "sm")}</li>
    {/each}
  </ul>
{/snippet}

{#snippet colorValue()}
  <span class="inline-flex items-center gap-2">
    <span
      class="size-3 shrink-0 rounded-full ring-1 ring-line2"
      style:background={color}
      aria-hidden="true"
    ></span>
    <span class="font-mono">{color}</span>
  </span>
{/snippet}

<div class="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_200px] lg:items-start">
  {#if failedArt !== id}
    <div class="h-64 border border-line bg-surf lg:order-last lg:h-104">
      <!-- A new element per character: a reused one keeps showing the last character's art
           until the next one has loaded. -->
      {#key id}
        <img
          src={assets.characterTrim(id)}
          alt=""
          decoding="async"
          class="size-full object-contain"
          onerror={() => (failedArt = id)}
        />
      {/key}
    </div>
  {/if}

  <div class="flex min-w-0 flex-col gap-3">
    {#if showName || englishName || introduction}
      <div class="flex flex-col gap-2 border border-line bg-surf px-4 py-3">
        {#if showName || englishName}
          <div class="flex flex-col gap-0.5">
            {#if showName}
              <p class="flex flex-wrap items-end gap-x-2 text-xl font-black">
                {#each nameParts as part, index (index)}
                  {#if part.ruby}
                    <ruby
                      >{part.text}<rt class="text-[10px] font-bold text-muted">{part.ruby}</rt
                      ></ruby
                    >
                  {:else}
                    <span>{part.text}</span>
                  {/if}
                {/each}
              </p>
            {/if}
            {#if englishName}<p class="font-mono text-xs text-muted">{englishName}</p>{/if}
          </div>
        {/if}
        {#if introduction}<p class="text-sm/relaxed">{introduction}</p>{/if}
      </div>
    {/if}

    <dl class="grid grid-cols-2 gap-px border border-line bg-line">
      {#if unit}{@render cell(text().t("characters.profile.unit"), unitValue, true)}{/if}
      {#if supportUnits.length > 0}
        {@render cell(text().t("characters.profile.supportUnits"), supportValue, true)}
      {/if}
      {@render cell(text().t("characters.profile.color"), colorValue)}
      {#each rows as row, index (row.field)}
        {#snippet value()}{row.value}{/snippet}
        {@render cell(
          text().t(row.labelKey),
          value,
          // A last cell alone on its row takes the whole row (after the color, which pairs).
          index === rows.length - 1 && (1 + rows.length) % 2 === 1
        )}
      {/each}
    </dl>

    <ul class="grid grid-cols-1 gap-px border border-line bg-line">
      <li>
        <ContentRow
          href={storyPath(region, { kind: "character", id, no: 1 })}
          title={text().f("characters.story.selfTitle", { name })}
          value={`▶ ${text().t("characters.story.read")}`}
        />
      </li>
    </ul>
  </div>
</div>
