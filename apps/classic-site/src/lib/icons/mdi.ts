/**
 * Offline MDI icon registry for @iconify/svelte; no icon is fetched from the network. The three
 * Reborn apps' registries (their pages' components render those icons here too) and the kit's
 * shell icons register first; `./routes/<first path segment>.ts` holds the icons only that
 * path's pages render, and each page imports its own group.
 *
 * To add an icon, import it from `@iconify-icons/mdi/<name>` in the group of the route that
 * renders it; `mdi-routes.test.ts` names the file to edit when one is missing.
 */
import "#content/lib/icons/mdi.js";
import "#tools/lib/icons/mdi.js";
import "#media-lab/lib/icons/mdi.js";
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

// Every route group plus `rare.ts`, each its own chunk. A page imports its own group; these
// are fetched only when an icon is asked for that is not registered yet.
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
