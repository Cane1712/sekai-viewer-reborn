<script lang="ts">
  import Icon from "@iconify/svelte";
  import { checkIcon } from "./icons";
  import { getThemeColor, type ThemeName } from "./theme-controls.types";
  import { themePalettes } from "./theme-palettes";

  // A round sample of a palette in its character's colour code. Decorative: the control
  // around it carries the palette's name. `checked` adds a check mark in the palette's own
  // ink, which keeps 4.5:1 on the colour. Size it with `class`.
  type Props = { name: ThemeName; checked?: boolean; class?: string };
  let { name, checked = false, class: className = "" }: Props = $props();
</script>

<span
  class={`inline-flex shrink-0 items-center justify-center rounded-full border border-base-content/20 ${className}`}
  style:background-color={getThemeColor(name)}
  style:color={themePalettes[name].light.primaryContent}
  data-theme-swatch={name}
  aria-hidden="true"
  >{#if checked}<Icon icon={checkIcon} class="size-[60%]" aria-hidden="true" />{/if}</span
>
