// Icons the pages under `/comics` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import twitter from "@iconify-icons/mdi/twitter";
import helpCircleOutline from "@iconify-icons/mdi/help-circle-outline";
import filter from "@iconify-icons/mdi/filter";
import filterOutline from "@iconify-icons/mdi/filter-outline";
import sortVariant from "@iconify-icons/mdi/sort-variant";
import rotateLeft from "@iconify-icons/mdi/rotate-left";
import vk from "@iconify-icons/mdi/vk";
import youtube from "@iconify-icons/mdi/youtube";
import telegram from "@iconify-icons/mdi/telegram";

const icons: Record<string, IconifyIcon> = {
  "mdi:twitter": twitter,
  "mdi:help-circle-outline": helpCircleOutline,
  "mdi:filter": filter,
  "mdi:filter-outline": filterOutline,
  "mdi:sort-variant": sortVariant,
  "mdi:rotate-left": rotateLeft,
  "mdi:vk": vk,
  "mdi:youtube": youtube,
  "mdi:telegram": telegram
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
