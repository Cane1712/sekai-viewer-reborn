<!-- MUI Checkbox, optionally inside a FormControlLabel when `label` is given. -->
<script lang="ts">
  type Props = {
    checked?: boolean;
    indeterminate?: boolean;
    label?: string;
    /** Accessible name when there is no visible `label`. */
    ariaLabel?: string;
    onchange?: (checked: boolean) => void;
    color?: "primary" | "secondary";
    size?: "medium" | "small";
    labelPlacement?: "end" | "start";
    disabled?: boolean;
    name?: string;
    value?: string;
    id?: string;
    class?: string;
  };

  let {
    checked = $bindable(false),
    indeterminate = false,
    label,
    ariaLabel,
    onchange,
    color = "primary",
    size = "medium",
    labelPlacement = "end",
    disabled = false,
    name,
    value,
    id,
    class: className = ""
  }: Props = $props();
</script>

{#snippet control()}
  <span
    class={[
      "cv-checkbox",
      color === "secondary" && "cv-checkbox--secondary",
      size === "small" && "cv-checkbox--small",
      !label && className
    ]}
  >
    <input
      type="checkbox"
      {id}
      {name}
      {value}
      {disabled}
      {indeterminate}
      bind:checked
      aria-label={label ? undefined : ariaLabel}
      onchange={() => onchange?.(checked)}
    />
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
    <span>{label}</span>
  </label>
{:else}
  {@render control()}
{/if}
