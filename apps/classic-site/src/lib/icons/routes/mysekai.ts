// Icons the pages under `/mysekai` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import viewGridOutline from "@iconify-icons/mdi/view-grid-outline";
import viewAgendaOutline from "@iconify-icons/mdi/view-agenda-outline";
import viewComfyOutline from "@iconify-icons/mdi/view-comfy-outline";
import helpCircleOutline from "@iconify-icons/mdi/help-circle-outline";
import viewGrid from "@iconify-icons/mdi/view-grid";
import viewAgenda from "@iconify-icons/mdi/view-agenda";
import viewComfy from "@iconify-icons/mdi/view-comfy";
import filter from "@iconify-icons/mdi/filter";
import filterOutline from "@iconify-icons/mdi/filter-outline";
import sortVariant from "@iconify-icons/mdi/sort-variant";
import rotateLeft from "@iconify-icons/mdi/rotate-left";
import imageMultiple from "@iconify-icons/mdi/image-multiple";

const icons: Record<string, IconifyIcon> = {
  "mdi:view-grid-outline": viewGridOutline,
  "mdi:view-agenda-outline": viewAgendaOutline,
  "mdi:view-comfy-outline": viewComfyOutline,
  "mdi:help-circle-outline": helpCircleOutline,
  "mdi:view-grid": viewGrid,
  "mdi:view-agenda": viewAgenda,
  "mdi:view-comfy": viewComfy,
  "mdi:filter": filter,
  "mdi:filter-outline": filterOutline,
  "mdi:sort-variant": sortVariant,
  "mdi:rotate-left": rotateLeft,
  "mdi:image-multiple": imageMultiple
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
