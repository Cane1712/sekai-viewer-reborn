// Icons the pages under `/music-recommender` render beyond the shell set in ../mdi.ts; mdi-routes.test.ts keeps it complete.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import arrowUp from "@iconify-icons/mdi/arrow-up";
import magnify from "@iconify-icons/mdi/magnify";
import openInNew from "@iconify-icons/mdi/open-in-new";
import playlistMusicOutline from "@iconify-icons/mdi/playlist-music-outline";

const icons: Record<string, IconifyIcon> = {
  "mdi:arrow-up": arrowUp,
  "mdi:magnify": magnify,
  "mdi:open-in-new": openInNew,
  "mdi:playlist-music-outline": playlistMusicOutline
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
