<!-- MUI Radio: a real radio input inside the 42px round `.cv-radio` target (20px ring, primary
     dot when checked), wrapped in a FormControlLabel when a label is given. -->
<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    name: string;
    value: string;
    checked?: boolean;
    /** Visible label text. */
    label?: string;
    /** Visible label content; replaces `label` when given (for an icon plus text). */
    children?: Snippet;
    /** Accessible name when there is no visible label. */
    ariaLabel?: string;
    onchange?: (value: string) => void;
    color?: "primary" | "secondary";
    size?: "medium" | "small";
    disabled?: boolean;
    id?: string;
    class?: string;
  };

  let {
    name,
    value,
    checked = false,
    label,
    children,
    ariaLabel,
    onchange,
    color = "primary",
    size = "medium",
    disabled = false,
    id,
    class: className = ""
  }: Props = $props();

  const hasLabel = $derived(Boolean(children || label));
</script>

{#snippet control()}
  <span
    class={[
      "cv-radio",
      color === "secondary" && "cv-radio--secondary",
      size === "small" && "cv-radio--small",
      !hasLabel && className
    ]}
  >
    <input
      type="radio"
      {id}
      {name}
      {value}
      {checked}
      {disabled}
      aria-label={hasLabel ? undefined : ariaLabel}
      onchange={() => onchange?.(value)}
    />
  </span>
{/snippet}

{#if hasLabel}
  <label
    class={["cv-form-control-label", disabled && "cv-form-control-label--disabled", className]}
  >
    {@render control()}
    {#if children}
      <span class="cv-radio-label">{@render children()}</span>
    {:else}
      <span>{label}</span>
    {/if}
  </label>
{:else}
  {@render control()}
{/if}

<style>
  /* An icon and text side by side. */
  .cv-radio-label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
</style>
