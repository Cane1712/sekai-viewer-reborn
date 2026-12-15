/**
 * Offline MDI icon registry; no icon is fetched from the network. Reborn's registry and the
 * kit's shell icons load first; `./routes/<first path segment>.ts` holds the icons only the
 * pages under that path render, and each page imports its own group. To add an icon, import its
 * data in the group of the route that renders it; `mdi-routes.test.ts` names the file to edit
 * when one is missing.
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

// Fetched only when an icon is asked for that is not registered yet.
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
  // Component tests render without a browser loader (and may stub @iconify/svelte without the
  // loader API), so every icon is registered up front there.
  await loadEveryGroup();
} else {
  setCustomIconLoader(async (name) => {
    await loadEveryGroup().catch(() => undefined);
    return registered[`mdi:${name}`] ?? null;
  }, "mdi");
}
