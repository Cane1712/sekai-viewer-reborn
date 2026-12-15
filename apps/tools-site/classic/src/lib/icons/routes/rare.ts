// Registered icons no tools page renders today, only components of the shared packages; loaded
// on demand so none goes missing. mdi-routes.test.ts keeps it complete.
import type { IconifyIcon } from "@iconify/svelte";
import fileRemoveOutline from "@iconify-icons/mdi/file-remove-outline";
import musicOff from "@iconify-icons/mdi/music-off";
import volumeHigh from "@iconify-icons/mdi/volume-high";
import pause from "@iconify-icons/mdi/pause";
import play from "@iconify-icons/mdi/play";
import volumeOff from "@iconify-icons/mdi/volume-off";
import stop from "@iconify-icons/mdi/stop";

const icons: Record<string, IconifyIcon> = {
  "mdi:file-remove-outline": fileRemoveOutline,
  "mdi:music-off": musicOff,
  "mdi:volume-high": volumeHigh,
  "mdi:pause": pause,
  "mdi:play": play,
  "mdi:volume-off": volumeOff,
  "mdi:stop": stop
};

export default icons;
