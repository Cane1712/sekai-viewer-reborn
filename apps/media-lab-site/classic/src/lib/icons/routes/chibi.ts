// Icons the pages under `/chibi` render beyond ../mdi.ts; mdi-routes.test.ts keeps it complete.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import arrowLeft from "@iconify-icons/mdi/arrow-left";
import chevronRight from "@iconify-icons/mdi/chevron-right";
import alertOutline from "@iconify-icons/mdi/alert-outline";
import alertCircleOutline from "@iconify-icons/mdi/alert-circle-outline";
import camera from "@iconify-icons/mdi/camera";
import recordCircleOutline from "@iconify-icons/mdi/record-circle-outline";
import arrowUp from "@iconify-icons/mdi/arrow-up";
import arrowDown from "@iconify-icons/mdi/arrow-down";
import deleteIcon from "@iconify-icons/mdi/delete";
import unfoldLessHorizontal from "@iconify-icons/mdi/unfold-less-horizontal";
import unfoldMoreHorizontal from "@iconify-icons/mdi/unfold-more-horizontal";
import flipHorizontal from "@iconify-icons/mdi/flip-horizontal";
import circleHalfFull from "@iconify-icons/mdi/circle-half-full";
import rotateRight from "@iconify-icons/mdi/rotate-right";
import magnifyPlus from "@iconify-icons/mdi/magnify-plus";

const icons: Record<string, IconifyIcon> = {
  "mdi:arrow-left": arrowLeft,
  "mdi:chevron-right": chevronRight,
  "mdi:alert-outline": alertOutline,
  "mdi:alert-circle-outline": alertCircleOutline,
  "mdi:camera": camera,
  "mdi:record-circle-outline": recordCircleOutline,
  "mdi:arrow-up": arrowUp,
  "mdi:arrow-down": arrowDown,
  "mdi:delete": deleteIcon,
  "mdi:unfold-less-horizontal": unfoldLessHorizontal,
  "mdi:unfold-more-horizontal": unfoldMoreHorizontal,
  "mdi:flip-horizontal": flipHorizontal,
  "mdi:circle-half-full": circleHalfFull,
  "mdi:rotate-right": rotateRight,
  "mdi:magnify-plus": magnifyPlus
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
