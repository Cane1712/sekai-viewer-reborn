// Icons the pages under `/event` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import openInNew from "@iconify-icons/mdi/open-in-new";
import cloudDownload from "@iconify-icons/mdi/cloud-download";
import alertCircle from "@iconify-icons/mdi/alert-circle";
import commentTextMultiple from "@iconify-icons/mdi/comment-text-multiple";
import alertOctagon from "@iconify-icons/mdi/alert-octagon";
import account from "@iconify-icons/mdi/account";
import codeJson from "@iconify-icons/mdi/code-json";

const icons: Record<string, IconifyIcon> = {
  "mdi:open-in-new": openInNew,
  "mdi:cloud-download": cloudDownload,
  "mdi:alert-circle": alertCircle,
  "mdi:comment-text-multiple": commentTextMultiple,
  "mdi:alert-octagon": alertOctagon,
  "mdi:account": account,
  "mdi:code-json": codeJson
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
