<!-- MUI TextField (outlined): an input with a floating label, notched outline and helper text. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLInputAttributes, HTMLTextareaAttributes } from "svelte/elements";

  type Props = Omit<HTMLInputAttributes, "size" | "value" | "class"> & {
    value?: string | number | null;
    label?: string;
    size?: "medium" | "small";
    variant?: "outlined" | "standard";
    fullWidth?: boolean;
    error?: boolean;
    helperText?: string;
    /** Renders a textarea with this many rows. */
    rows?: number;
    startAdornment?: Snippet;
    endAdornment?: Snippet;
    /** Margin above and below, as MUI's `margin` prop. */
    margin?: "none" | "dense" | "normal";
    class?: string;
    inputElement?: HTMLInputElement | HTMLTextAreaElement | null;
  };

  let {
    value = $bindable(""),
    label,
    size = "medium",
    variant = "outlined",
    fullWidth = false,
    error = false,
    helperText,
    rows,
    startAdornment,
    endAdornment,
    margin = "none",
    class: className = "",
    id,
    disabled,
    inputElement = $bindable(null),
    ...rest
  }: Props = $props();

  const uid = $props.id();
  const inputId = $derived(id ?? `${uid}-input`);
  const helperId = `${uid}-helper`;
  // The caller's own description and invalid state stay; the helper text and `error` add to them.
  const describedBy = $derived(
    [rest["aria-describedby"], helperText ? helperId : null].filter(Boolean).join(" ") || undefined
  );
  const invalid = $derived(error || rest["aria-invalid"] || undefined);
</script>

<div
  class={[
    "cv-text-field",
    fullWidth && "cv-text-field--full-width",
    margin === "dense" && "cv-form-control--margin-dense",
    margin === "normal" && "cv-form-control--margin-normal",
    className
  ]}
>
  <div
    class={[
      "cv-input",
      size === "small" && "cv-input--small",
      variant === "standard" && "cv-input--standard",
      fullWidth && "cv-input--full-width",
      error && "cv-input--error",
      disabled && "cv-input--disabled",
      startAdornment && "cv-input--adorned-start",
      endAdornment && "cv-input--adorned-end",
      !label && "cv-input--no-label"
    ]}
  >
    {#if startAdornment}
      <span class="cv-input-adornment cv-input-adornment--start">{@render startAdornment()}</span>
    {/if}
    {#if rows}
      <textarea
        bind:this={inputElement}
        bind:value
        {...rest as HTMLTextareaAttributes}
        id={inputId}
        class="cv-input__input"
        {rows}
        {disabled}
        placeholder={rest.placeholder ?? " "}
        aria-invalid={invalid}
        aria-describedby={describedBy}></textarea>
    {:else}
      <input
        bind:this={inputElement}
        bind:value
        {...rest}
        id={inputId}
        class="cv-input__input"
        {disabled}
        placeholder={rest.placeholder ?? " "}
        aria-invalid={invalid}
        aria-describedby={describedBy}
      />
    {/if}
    {#if label}
      <label class="cv-input-label" for={inputId}>{label}</label>
    {/if}
    {#if endAdornment}
      <span class="cv-input-adornment cv-input-adornment--end">{@render endAdornment()}</span>
    {/if}
    <fieldset class="cv-input__outline" aria-hidden="true">
      <legend
        >{#if label}<span>{label}</span>{/if}</legend
      >
    </fieldset>
  </div>
  {#if helperText}
    <p class={["cv-helper-text", error && "cv-helper-text--error"]} id={helperId}>{helperText}</p>
  {/if}
</div>
