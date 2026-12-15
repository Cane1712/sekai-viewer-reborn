// Icons the pages under `/events` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import helpCircleOutline from "@iconify-icons/mdi/help-circle-outline";
import filter from "@iconify-icons/mdi/filter";
import filterOutline from "@iconify-icons/mdi/filter-outline";
import sortVariant from "@iconify-icons/mdi/sort-variant";
import pound from "@iconify-icons/mdi/pound";
import update from "@iconify-icons/mdi/update";
import rotateLeft from "@iconify-icons/mdi/rotate-left";
import alertCircle from "@iconify-icons/mdi/alert-circle";
import sortAlphabeticalVariant from "@iconify-icons/mdi/sort-alphabetical-variant";
import notificationClearAll from "@iconify-icons/mdi/notification-clear-all";

const icons: Record<string, IconifyIcon> = {
  "mdi:help-circle-outline": helpCircleOutline,
  "mdi:filter": filter,
  "mdi:filter-outline": filterOutline,
  "mdi:sort-variant": sortVariant,
  "mdi:pound": pound,
  "mdi:update": update,
  "mdi:rotate-left": rotateLeft,
  "mdi:alert-circle": alertCircle,
  "mdi:sort-alphabetical-variant": sortAlphabeticalVariant,
  "mdi:notification-clear-all": notificationClearAll
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
