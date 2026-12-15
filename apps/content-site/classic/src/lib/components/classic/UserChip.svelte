<script lang="ts">
  import Icon from "@iconify/svelte";

  type Props = { name: string; avatar?: string | null };

  let { name, avatar = null }: Props = $props();
  // Falls back to the person icon when the image fails (some avatar hosts are gone).
  let failed = $state(false);
</script>

<span class="cv-chip">
  <span class="cv-chip__avatar" aria-hidden="true">
    {#if avatar && !failed}
      <img
        src={avatar}
        alt=""
        loading="lazy"
        decoding="async"
        referrerpolicy="no-referrer"
        onerror={() => (failed = true)}
      />
    {:else}
      <Icon icon="mdi:account" class="size-[75%]" />
    {/if}
  </span>
  <span class="cv-chip__label">{name}</span>
</span>
