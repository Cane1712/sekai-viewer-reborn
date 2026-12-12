<script lang="ts">
  import Icon from "@iconify/svelte";

  let {
    id,
    icon,
    label,
    ariaLabel = label,
    title = label,
    sortIndicatorIcon,
    pressed,
    class: className = "",
    onclick
  }: {
    id?: string;
    icon: string;
    label: string;
    ariaLabel?: string;
    title?: string;
    sortIndicatorIcon?: string;
    /** Set for a toggle button: exposed as aria-pressed. */
    pressed?: boolean;
    class?: string;
    onclick: (event: MouseEvent) => void;
  } = $props();

  const baseClass = "btn btn-sm btn-square size-11 p-0";

  const buttonClass = $derived(
    [baseClass, sortIndicatorIcon ? "relative overflow-visible" : "", className]
      .filter(Boolean)
      .join(" ")
  );
</script>

<button
  {id}
  type="button"
  class={buttonClass}
  {onclick}
  {title}
  aria-label={ariaLabel}
  aria-pressed={pressed}
>
  <Icon {icon} class="size-5" aria-hidden="true" />
  {#if sortIndicatorIcon}
    <span
      class="absolute bottom-1 right-1 grid size-3.5 place-items-center rounded-full bg-primary-content/90 text-(--color-primary)"
      aria-hidden="true"
    >
      <Icon icon={sortIndicatorIcon} class="size-3" />
    </span>
  {/if}
</button>
