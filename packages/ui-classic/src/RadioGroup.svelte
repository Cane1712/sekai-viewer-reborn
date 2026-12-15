<!-- MUI FormControl + FormLabel + RadioGroup: a fieldset whose legend is the group label,
     then one labelled Radio per option, in a row by default (`RadioGroup row`). -->
<script lang="ts" generics="T extends string">
  import type { Snippet } from "svelte";
  import Radio from "./Radio.svelte";

  type Option = {
    value: T;
    label: string;
    /** `lang` for a label written in another language (a language's own name). */
    lang?: string;
    disabled?: boolean;
  };

  type Props = {
    label: string;
    name: string;
    options: readonly Option[];
    value?: T;
    onchange?: (value: T) => void;
    row?: boolean;
    color?: "primary" | "secondary";
    /** Custom label content per option, for example an icon before the text. */
    optionLabel?: Snippet<[Option]>;
    class?: string;
  };

  let {
    label,
    name,
    options,
    value = $bindable(),
    onchange,
    row = true,
    color = "primary",
    optionLabel,
    class: className = ""
  }: Props = $props();

  const select = (next: string): void => {
    value = next as T;
    onchange?.(next as T);
  };
</script>

<fieldset class={["cv-form-control", className]}>
  <legend class="cv-form-label">{label}</legend>
  <div class={["cv-form-group", row && "cv-form-group--row"]}>
    {#each options as option (option.value)}
      <Radio
        {name}
        {color}
        value={option.value}
        checked={value === option.value}
        disabled={option.disabled}
        onchange={select}
      >
        {#if optionLabel}
          {@render optionLabel(option)}
        {:else}
          <span lang={option.lang}>{option.label}</span>
        {/if}
      </Radio>
    {/each}
  </div>
</fieldset>
