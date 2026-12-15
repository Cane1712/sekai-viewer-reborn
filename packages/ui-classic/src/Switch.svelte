<!-- MUI Switch, optionally inside a FormControlLabel when `label` is given. -->
<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    checked?: boolean;
    /** Text, or a snippet for a label with markup. */
    label?: string | Snippet;
    /** Accessible name when there is no visible `label`. */
    ariaLabel?: string;
    onchange?: (checked: boolean) => void;
    color?: "primary" | "secondary";
    size?: "medium" | "small";
    labelPlacement?: "end" | "start";
    disabled?: boolean;
    name?: string;
    id?: string;
    class?: string;
  };

  let {
    checked = $bindable(false),
    label,
    ariaLabel,
    onchange,
    color = "primary",
    size = "medium",
    labelPlacement = "end",
    disabled = false,
    name,
    id,
    class: className = ""
  }: Props = $props();
</script>

{#snippet control()}
  <span
    class={[
      "cv-switch",
      color === "secondary" && "cv-switch--secondary",
      size === "small" && "cv-switch--small",
      !label && className
    ]}
  >
    <input
      type="checkbox"
      role="switch"
      {id}
      {name}
      {disabled}
      bind:checked
      aria-label={label ? undefined : ariaLabel}
      onchange={() => onchange?.(checked)}
    />
    <span class="cv-switch__track" aria-hidden="true"></span>
    <span class="cv-switch__thumb" aria-hidden="true"></span>
  </span>
{/snippet}

{#if label}
  <label
    class={[
      "cv-form-control-label",
      labelPlacement === "start" && "cv-form-control-label--start",
      disabled && "cv-form-control-label--disabled",
      className
    ]}
  >
    {@render control()}
    <span
      >{#if typeof label === "function"}{@render label()}{:else}{label}{/if}</span
    >
  </label>
{:else}
  {@render control()}
{/if}
