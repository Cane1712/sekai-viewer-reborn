<!-- Shown while `releaseAt` is in the future, or always when no time is given. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { isUnreleased } from "./time.js";

  type Props = {
    releaseAt?: number | string | Date | null;
    label: string;
    size?: "medium" | "small";
    class?: string;
  };

  let { releaseAt = null, label, size = "medium", class: className = "" }: Props = $props();

  const show = $derived(releaseAt === null || isUnreleased(releaseAt));
</script>

{#if show}
  <span class={["cv-chip cv-chip--secondary", size === "small" && "cv-chip--small", className]}>
    <Icon icon="mdi:alert-circle" class="cv-chip__icon" aria-hidden="true" />
    <span class="cv-chip__label">{label}</span>
  </span>
{/if}
