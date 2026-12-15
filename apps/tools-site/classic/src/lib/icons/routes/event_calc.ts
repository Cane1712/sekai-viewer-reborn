// Icons the pages under `/event_calc` render beyond the shell set in ../mdi.ts; mdi-routes.test.ts keeps it complete.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import arrowUp from "@iconify-icons/mdi/arrow-up";

const icons: Record<string, IconifyIcon> = {
  "mdi:arrow-up": arrowUp
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
