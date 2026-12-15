// Icons the pages under `/virtual-live` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import cloudDownload from "@iconify-icons/mdi/cloud-download";
import commentTextMultiple from "@iconify-icons/mdi/comment-text-multiple";
import alertOctagon from "@iconify-icons/mdi/alert-octagon";
import account from "@iconify-icons/mdi/account";
import codeJson from "@iconify-icons/mdi/code-json";

const icons: Record<string, IconifyIcon> = {
  "mdi:code-json": codeJson,
  "mdi:cloud-download": cloudDownload,
  "mdi:comment-text-multiple": commentTextMultiple,
  "mdi:alert-octagon": alertOctagon,
  "mdi:account": account
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
