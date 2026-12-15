/**
 * Offline MDI icon registry; no icon is fetched from the network. To add an icon, import its
 * data in `./routes/<first path segment>.ts` for the route that renders it; `mdi-routes.test.ts`
 * names the file to edit when one is missing.
 */
import "#lib/icons/mdi.js";
import { addIcon, setCustomIconLoader, type IconifyIcon } from "@iconify/svelte";
import { classicIcons } from "@platform/ui-classic/icons";

type IconGroup = Record<string, IconifyIcon>;

const registered: IconGroup = {};

const register = (group: IconGroup): void => {
  for (const [name, data] of Object.entries(group)) {
    registered[name] = data;
    addIcon(name, data);
  }
};

register(classicIcons as IconGroup);

// Fetched only when an icon is asked for that is not registered yet, so nothing goes missing.
const groupModules = import.meta.glob<{ default: IconGroup }>("./routes/*.ts");

let everything: Promise<void> | null = null;

const loadEveryGroup = (): Promise<void> => {
  everything ??= Promise.all(
    Object.values(groupModules).map(async (load) => register((await load()).default))
  ).then(
    () => undefined,
    (error: unknown) => {
      // Let a later call retry after a failed chunk request.
      everything = null;
      throw error;
    }
  );
  return everything;
};

if (import.meta.env.MODE === "test") {
  // Component tests may stub @iconify/svelte without the loader API.
  await loadEveryGroup();
} else {
  setCustomIconLoader(async (name) => {
    await loadEveryGroup().catch(() => undefined);
    return registered[`mdi:${name}`] ?? null;
  }, "mdi");
}
