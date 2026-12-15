// Icons the pages under `/music_meta` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import openInNew from "@iconify-icons/mdi/open-in-new";
import magnify from "@iconify-icons/mdi/magnify";

const icons: Record<string, IconifyIcon> = {
  "mdi:open-in-new": openInNew,
  "mdi:magnify": magnify
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
