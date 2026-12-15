<!-- Game text by the content translation mode; mirrors content-site's component, as apps may not
     import each other. With neither `translated` nor `contentKey`, one line in every mode. -->
<script lang="ts">
  import {
    contentTransLines,
    interpolateContentTranslation
  } from "#classic/story/content-translation.js";
  import {
    currentContentTransMode,
    lookupPageContentTranslation
  } from "#classic/story/content-translation.svelte.js";

  type Variant = "h6" | "subtitle1" | "subtitle2" | "body1" | "body2" | "caption";

  type Props = {
    original: string;
    /** `namespace:key`, e.g. `card_prefix:12`. */
    contentKey?: string;
    /** Wins over `contentKey`. */
    translated?: string | null;
    /** Values for `{{name}}` placeholders in the translation. */
    values?: Record<string, string | number>;
    variant?: Variant;
    translatedVariant?: Variant;
    align?: "left" | "right" | "center";
    /** Element for each line; spans (displayed as blocks) are valid inside buttons and links. */
    as?: "span" | "p" | "div";
    /**
     * For tiles in a grid row: in mode "both", keep the second line's height (empty) when there
     * is no translation, so a row's tiles stay the same height.
     */
    reserveSecondLine?: boolean;
    class?: string;
  };

  let {
    original,
    contentKey,
    translated,
    values,
    variant = "body1",
    translatedVariant,
    align,
    as = "span",
    reserveSecondLine = false,
    class: className = ""
  }: Props = $props();

  const translation = $derived.by((): string | null | undefined => {
    const raw =
      translated !== undefined
        ? translated
        : contentKey
          ? lookupPageContentTranslation(contentKey)
          : undefined;
    return typeof raw === "string" && values ? interpolateContentTranslation(raw, values) : raw;
  });
  const mode = $derived(currentContentTransMode());
  const lines = $derived(contentTransLines(mode, original, translation));
  // In "translated" mode the one line is the translation and takes the translated style.
  const firstVariant = $derived(
    mode === "translated" && lines.second === null && lines.first !== original
      ? (translatedVariant ?? variant)
      : variant
  );
</script>

<svelte:element
  this={as}
  class={[`cv-${firstVariant} block`, lines.second !== null && "cv-text-primary", className]}
  style:text-align={align}>{lines.first}</svelte:element
>
{#if lines.second !== null}
  <svelte:element
    this={as}
    class={[`cv-${translatedVariant ?? variant} cv-text-secondary block`, className]}
    style:text-align={align}>{lines.second}</svelte:element
  >
{:else if reserveSecondLine && mode === "both"}
  <svelte:element
    this={as}
    class={[`cv-${translatedVariant ?? variant} invisible block`, className]}
    aria-hidden="true">&nbsp;</svelte:element
  >
{/if}
