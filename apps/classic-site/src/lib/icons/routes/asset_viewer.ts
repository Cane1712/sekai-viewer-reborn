// Icons the pages under `/asset_viewer` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import openInNew from "@iconify-icons/mdi/open-in-new";
import folder from "@iconify-icons/mdi/folder";
import fileImage from "@iconify-icons/mdi/file-image";
import fileVideo from "@iconify-icons/mdi/file-video";
import fileMusic from "@iconify-icons/mdi/file-music";
import fileCodeOutline from "@iconify-icons/mdi/file-code-outline";
import dotsHorizontal from "@iconify-icons/mdi/dots-horizontal";
import cloudDownload from "@iconify-icons/mdi/cloud-download";

const icons: Record<string, IconifyIcon> = {
  "mdi:open-in-new": openInNew,
  "mdi:folder": folder,
  "mdi:file-image": fileImage,
  "mdi:file-video": fileVideo,
  "mdi:file-music": fileMusic,
  "mdi:file-code-outline": fileCodeOutline,
  "mdi:dots-horizontal": dotsHorizontal,
  "mdi:cloud-download": cloudDownload
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
