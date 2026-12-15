// Icons the pages under `/tracker` render beyond the shell set in ../mdi.ts; mdi-routes.test.ts keeps it complete.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import calendarStar from "@iconify-icons/mdi/calendar-star";

const icons: Record<string, IconifyIcon> = {
  "mdi:calendar-star": calendarStar
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
