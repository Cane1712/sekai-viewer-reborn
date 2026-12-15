// Icons the pages under `/missions` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import helpCircleOutline from "@iconify-icons/mdi/help-circle-outline";
import playlistCheck from "@iconify-icons/mdi/playlist-check";
import filter from "@iconify-icons/mdi/filter";
import filterOutline from "@iconify-icons/mdi/filter-outline";
import sortVariant from "@iconify-icons/mdi/sort-variant";
import rotateLeft from "@iconify-icons/mdi/rotate-left";

const icons: Record<string, IconifyIcon> = {
  "mdi:help-circle-outline": helpCircleOutline,
  "mdi:playlist-check": playlistCheck,
  "mdi:filter": filter,
  "mdi:filter-outline": filterOutline,
  "mdi:sort-variant": sortVariant,
  "mdi:rotate-left": rotateLeft
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
