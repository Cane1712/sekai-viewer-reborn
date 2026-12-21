<script lang="ts">
  // The reminder switches (Settings › Reminders and the welcome sheet's last step): off and
  // disabled until notifications are allowed, the saved choice coming back then (NotifyGate
  // stands above them).
  import Switch from "#lib/components/Switch.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { reminderKinds, type ReminderKind } from "#lib/prefs/prefs.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { notificationAccess } from "./permission.svelte.js";

  const text = useText();
  // Only the choices whose name alone does not say what they do get a line under them.
  const hints = $derived<Partial<Record<ReminderKind, string>>>({
    oshiCard: text().t("settings.reminders.oshiCard.hint"),
    live: text().t("settings.reminders.live.hint")
  });
  const setReminder = (kind: ReminderKind, on: boolean): void =>
    prefs.set("reminders", { ...prefs.current.reminders, [kind]: on });
</script>

{#each reminderKinds as kind (kind)}
  <Switch
    label={text().t(`settings.reminders.${kind}`)}
    hint={hints[kind]}
    checked={notificationAccess.allowed && prefs.current.reminders[kind]}
    disabled={!notificationAccess.allowed}
    onchange={(checked) => setReminder(kind, checked)}
  />
{/each}
