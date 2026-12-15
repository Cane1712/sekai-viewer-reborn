// Icons the pages under `/live2d` render beyond ../mdi.ts; mdi-routes.test.ts keeps it complete.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import arrowLeft from "@iconify-icons/mdi/arrow-left";
import chevronRight from "@iconify-icons/mdi/chevron-right";
import plus from "@iconify-icons/mdi/plus";
import play from "@iconify-icons/mdi/play";
import alertOutline from "@iconify-icons/mdi/alert-outline";
import alertCircleOutline from "@iconify-icons/mdi/alert-circle-outline";
import accountGroup from "@iconify-icons/mdi/account-group";
import accountCircle from "@iconify-icons/mdi/account-circle";
import volumeLow from "@iconify-icons/mdi/volume-low";
import cloudDownload from "@iconify-icons/mdi/cloud-download";
import fullscreen from "@iconify-icons/mdi/fullscreen";
import fullscreenExit from "@iconify-icons/mdi/fullscreen-exit";
import camera from "@iconify-icons/mdi/camera";
import restart from "@iconify-icons/mdi/restart";
import pause from "@iconify-icons/mdi/pause";
import magnifyPlus from "@iconify-icons/mdi/magnify-plus";
import magnifyMinus from "@iconify-icons/mdi/magnify-minus";
import fitToPageOutline from "@iconify-icons/mdi/fit-to-page-outline";

const icons: Record<string, IconifyIcon> = {
  "mdi:arrow-left": arrowLeft,
  "mdi:chevron-right": chevronRight,
  "mdi:plus": plus,
  "mdi:play": play,
  "mdi:alert-outline": alertOutline,
  "mdi:alert-circle-outline": alertCircleOutline,
  "mdi:account-group": accountGroup,
  "mdi:account-circle": accountCircle,
  "mdi:volume-low": volumeLow,
  "mdi:cloud-download": cloudDownload,
  "mdi:fullscreen": fullscreen,
  "mdi:fullscreen-exit": fullscreenExit,
  "mdi:camera": camera,
  "mdi:restart": restart,
  "mdi:pause": pause,
  "mdi:magnify-plus": magnifyPlus,
  "mdi:magnify-minus": magnifyMinus,
  "mdi:fit-to-page-outline": fitToPageOutline
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
