// Icons the pages under `/settings` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import paletteOutline from "@iconify-icons/mdi/palette-outline";
import brightnessAuto from "@iconify-icons/mdi/brightness-auto";
import eyeOutline from "@iconify-icons/mdi/eye-outline";
import brightness4 from "@iconify-icons/mdi/brightness-4";
import brightness7 from "@iconify-icons/mdi/brightness-7";
import graphOutline from "@iconify-icons/mdi/graph-outline";

const icons: Record<string, IconifyIcon> = {
  "mdi:palette-outline": paletteOutline,
  "mdi:brightness-auto": brightnessAuto,
  "mdi:eye-outline": eyeOutline,
  "mdi:brightness-4": brightness4,
  "mdi:brightness-7": brightness7,
  "mdi:graph-outline": graphOutline
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
