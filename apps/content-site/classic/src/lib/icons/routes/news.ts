// Icons the pages under `/news` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import arrowDown from "@iconify-icons/mdi/arrow-down";
import openInNew from "@iconify-icons/mdi/open-in-new";

const icons: Record<string, IconifyIcon> = {
  "mdi:arrow-down": arrowDown,
  "mdi:open-in-new": openInNew
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
