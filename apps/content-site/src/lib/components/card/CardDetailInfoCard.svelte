<script lang="ts">
  import { resolve } from "$app/paths";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import type { CardDetail } from "#lib/domain/card-detail.js";
  import { getCardGachaVoiceAssetURL } from "#lib/assets/index.js";
  import { formatUnitFallbackLabel } from "#lib/domain/unit-profile.js";
  import { UnitIconBadge, VoicePlayButton } from "@platform/ui-shell";
  import { resolveCanonicalUnitSlug } from "#lib/domain/unit-icon.js";
  import Icon from "@iconify/svelte";

  /**
   * Only what the hero does not show: the support unit, the gacha phrase with its voice,
   * and the internal resource code. ID, name, character, unit, attribute, rarity, type,
   * and release date live in `CardDetailHero`.
   */
  let {
    card,
    region,
    title,
    internalResourceCodeLabel,
    supportUnitLabel,
    gachaPhraseLabel,
    audioPlayLabel,
    audioLoadFailedLabel,
    unitProfiles
  }: {
    card: CardDetail;
    region: SupportedRegion;
    title: string;
    internalResourceCodeLabel: string;
    supportUnitLabel: string;
    gachaPhraseLabel: string;
    audioPlayLabel: string;
    audioLoadFailedLabel: string;
    unitProfiles: Record<string, string>;
  } = $props();

  const normalizedGachaPhrase = $derived(card.gachaPhrase?.trim() ?? "");
  const shouldShowGachaPhrase = $derived(
    normalizedGachaPhrase.length > 0 && normalizedGachaPhrase !== "-"
  );
  const gachaPhraseAudioUrl = $derived(
    shouldShowGachaPhrase && card.assetBundleName
      ? getCardGachaVoiceAssetURL(card.assetBundleName)
      : null
  );

  const getDisplayUnitName = (unit: string | null | undefined): string | null => {
    if (!unit) {
      return null;
    }

    const normalizedUnit = unit.trim().toLowerCase();
    return unitProfiles[normalizedUnit] ?? formatUnitFallbackLabel(normalizedUnit);
  };
  const shouldShowSupportUnit = (): boolean =>
    card.supportUnit !== "none" || card.character?.unit === "piapro";
</script>

{#snippet row(label: string, value: string | null, unitSlug: string | null = null)}
  {#if value}
    {@const canonicalUnit = unitSlug ? resolveCanonicalUnitSlug(unitSlug) : null}
    {@const unitHref = canonicalUnit
      ? resolve("/unit/[region]/[unit]", { region, unit: canonicalUnit })
      : null}
    <svelte:element
      this={unitHref ? "a" : "div"}
      href={unitHref ?? undefined}
      class={`content-card-inset flex items-center gap-3 rounded-lg p-3 sm:px-4 outline-none transition-[background-color,border-color,transform] duration-180 ease-out ${
        unitHref
          ? "group/card-unit-row hover-lift hover:border-primary/35 hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          : ""
      }`}
      aria-label={unitHref ? `${label}: ${value}` : undefined}
      title={unitHref ? `${label}: ${value}` : undefined}
    >
      <div class="min-w-0 flex-1">
        <dt class="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">{label}</dt>
        <dd
          class={`mt-1 truncate text-sm font-medium ${unitHref ? "group-hover/card-unit-row:text-primary group-focus-visible/card-unit-row:text-primary" : ""}`}
        >
          {value}
        </dd>
      </div>
      {#if unitSlug}
        <UnitIconBadge unit={unitSlug} variant="lg" />
      {/if}
    </svelte:element>
  {/if}
{/snippet}

{#snippet gachaPhraseRow()}
  {#if shouldShowGachaPhrase}
    <div class="content-card-inset flex items-center justify-between gap-4 rounded-lg p-3 sm:px-4">
      <div class="min-w-0">
        <dt class="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">
          {gachaPhraseLabel}
        </dt>
        <dd class="mt-1 text-sm font-medium wrap-break-word">{normalizedGachaPhrase}</dd>
      </div>

      {#if gachaPhraseAudioUrl}
        <div class="flex shrink-0 items-center gap-3">
          <VoicePlayButton
            sources={[gachaPhraseAudioUrl]}
            playLabel={audioPlayLabel}
            errorLabel={audioLoadFailedLabel}
          />
        </div>
      {/if}
    </div>
  {/if}
{/snippet}

<article class="card content-card-shell shadow-sm">
  <div class="card-body gap-4 p-3 sm:p-5">
    <h2
      class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"
    >
      <Icon icon="mdi:card-account-details-outline" class="size-4" aria-hidden="true" />
      <span>{title}</span>
    </h2>

    <dl class="space-y-2">
      {#if shouldShowSupportUnit()}
        {@render row(
          supportUnitLabel,
          getDisplayUnitName(card.supportUnit),
          card.supportUnit ?? null
        )}
      {/if}
      {@render gachaPhraseRow()}
      {@render row(internalResourceCodeLabel, card.assetBundleName)}
    </dl>
  </div>
</article>
