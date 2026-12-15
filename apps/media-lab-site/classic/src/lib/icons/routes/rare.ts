// Icons the shared packages can render that no page group holds; the registry loads them
// when one is asked for.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import fileRemoveOutline from "@iconify-icons/mdi/file-remove-outline";
import musicOff from "@iconify-icons/mdi/music-off";
import volumeHigh from "@iconify-icons/mdi/volume-high";
import play from "@iconify-icons/mdi/play";
import stop from "@iconify-icons/mdi/stop";

const icons: Record<string, IconifyIcon> = {
  "mdi:file-remove-outline": fileRemoveOutline,
  "mdi:music-off": musicOff,
  "mdi:volume-high": volumeHigh,
  "mdi:play": play,
  "mdi:stop": stop
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
