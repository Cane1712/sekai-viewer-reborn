<!-- Renders a SnackbarQueue at the bottom left (bottom on phones), as notistack does. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { classicIcon } from "./icons";
  import type { SnackbarQueue, SnackbarVariant } from "./snackbar.svelte";

  type Props = {
    queue: SnackbarQueue;
  };

  let { queue }: Props = $props();

  const variantIcons: Record<Exclude<SnackbarVariant, "default">, string> = {
    success: "mdi:check-circle-outline",
    error: "mdi:alert-circle-outline",
    warning: "mdi:alert-outline",
    info: "mdi:information-outline"
  };
</script>

<!-- Polite for the common case; errors are also announced through role="alert". -->
<div class="cv-snackbar-stack" aria-live="polite">
  {#each queue.items as item (item.id)}
    <div
      class={["cv-snackbar", item.variant !== "default" && `cv-snackbar--${item.variant}`]}
      role={item.variant === "error" ? "alert" : "status"}
    >
      <div class="cv-snackbar__message">
        {#if item.variant !== "default"}
          <span class="cv-snackbar__icon" aria-hidden="true">
            <Icon icon={classicIcon(variantIcons[item.variant])} />
          </span>
        {/if}
        {item.message}
      </div>
      {#if item.action || item.closeLabel}
        <div class="cv-snackbar__action">
          {#if item.action}
            {@const action = item.action}
            <button
              type="button"
              class="cv-button cv-button--inherit cv-button--small"
              onclick={() => {
                action.onClick();
                queue.close(item.id);
              }}
            >
              {action.label}
            </button>
          {/if}
          {#if item.closeLabel}
            <button
              type="button"
              class="cv-icon-button cv-icon-button--inherit cv-icon-button--small"
              aria-label={item.closeLabel}
              onclick={() => queue.close(item.id)}
            >
              <Icon icon={classicIcon("mdi:close")} />
            </button>
          {/if}
        </div>
      {/if}
    </div>
  {/each}
</div>
