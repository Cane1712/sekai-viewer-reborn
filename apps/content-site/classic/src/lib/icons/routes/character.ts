// Icons the pages under `/character` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import medalOutline from "@iconify-icons/mdi/medal-outline";
import openInNew from "@iconify-icons/mdi/open-in-new";
import playlistCheck from "@iconify-icons/mdi/playlist-check";
import imageMultiple from "@iconify-icons/mdi/image-multiple";

const icons: Record<string, IconifyIcon> = {
  "mdi:medal-outline": medalOutline,
  "mdi:open-in-new": openInNew,
  "mdi:playlist-check": playlistCheck,
  "mdi:image-multiple": imageMultiple
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
