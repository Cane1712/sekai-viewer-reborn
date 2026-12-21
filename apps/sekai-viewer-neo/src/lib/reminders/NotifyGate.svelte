<script lang="ts">
  // What stands between the visitor and reminders while this site may not notify: the browser
  // has not asked yet (Allow asks it), blocks this site (how to unblock), or cannot receive push
  // messages (the Home Screen hint). Nothing once notifications are allowed. Reminder controls
  // stay disabled until then (Settings › Reminders, a virtual live's Remind me).
  import Button from "#lib/components/content/Button.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { notificationAccess } from "./permission.svelte.js";

  const text = useText();
</script>

{#if notificationAccess.state === "default"}
  <div
    class="flex flex-wrap items-center gap-x-3 gap-y-2 border-l-2 border-hi bg-surf px-3 py-2"
    role="status"
  >
    <span class="flex-1 text-xs font-bold">{text().t("settings.reminders.needAllow")}</span>
    <Button variant="primary" size="sm" onclick={() => void notificationAccess.request()}
      >{text().t("settings.reminders.allow")}</Button
    >
  </div>
{:else if notificationAccess.state === "denied"}
  <p class="border-l-2 border-now bg-surf px-3 py-2 text-xs font-bold" role="status">
    {text().t("settings.reminders.denied")}
  </p>
{:else if notificationAccess.state === "unsupported"}
  <p class="border-l-2 border-line2 bg-surf px-3 py-2 text-xs font-bold" role="status">
    {text().t("settings.reminders.homeScreen")}
  </p>
{/if}
