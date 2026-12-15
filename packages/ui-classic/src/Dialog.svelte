<!-- MUI Dialog: modal paper over a backdrop, with focus trap, Escape and scroll lock. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { focusTrap, lockScroll, portal } from "./dom";

  type Props = {
    open: boolean;
    /** Called for Escape, a backdrop click, or a close control in the content. */
    onclose?: () => void;
    /** Rendered as `cv-dialog-title` and used as the accessible name. */
    title?: string;
    /** Accessible name when there is no `title`. */
    ariaLabel?: string;
    maxWidth?: "xs" | "sm" | "md" | "lg" | "xl" | false;
    fullWidth?: boolean;
    fullScreen?: boolean;
    /** Wraps `children` in `cv-dialog-content` (with `dividers` borders). Default true. */
    content?: boolean;
    dividers?: boolean;
    disableBackdropClose?: boolean;
    /** CSS selector of the element to focus first. */
    initialFocus?: string;
    class?: string;
    children?: Snippet;
    /** Rendered in `cv-dialog-actions` at the bottom. */
    actions?: Snippet;
  };

  let {
    open = $bindable(false),
    onclose,
    title,
    ariaLabel,
    maxWidth = "sm",
    fullWidth = false,
    fullScreen = false,
    content = true,
    dividers = false,
    disableBackdropClose = false,
    initialFocus,
    class: className = "",
    children,
    actions
  }: Props = $props();

  const id = $props.id();
  const titleId = `${id}-title`;

  const close = (): void => {
    open = false;
    onclose?.();
  };

  $effect(() => {
    if (!open) return;
    return lockScroll();
  });

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
    }
  };
</script>

{#if open}
  <div class="cv-modal" use:portal>
    <div class="cv-backdrop" aria-hidden="true"></div>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="cv-dialog__container"
      onclick={(event) => {
        if (event.target === event.currentTarget && !disableBackdropClose) close();
      }}
      onkeydown={onKeydown}
    >
      <div
        class={[
          "cv-dialog",
          maxWidth && `cv-dialog--${maxWidth}`,
          fullWidth && "cv-dialog--full-width",
          fullScreen && "cv-dialog--full-screen",
          className
        ]}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : ariaLabel}
        tabindex="-1"
        use:focusTrap={{ initialFocus }}
      >
        {#if title}
          <h2 class="cv-dialog-title" id={titleId}>{title}</h2>
        {/if}
        {#if content}
          <div class={["cv-dialog-content", dividers && "cv-dialog-content--dividers"]}>
            {@render children?.()}
          </div>
        {:else}
          {@render children?.()}
        {/if}
        {#if actions}
          <div class="cv-dialog-actions">{@render actions()}</div>
        {/if}
      </div>
    </div>
  </div>
{/if}
