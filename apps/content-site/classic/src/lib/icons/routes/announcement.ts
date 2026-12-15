// Icons the pages under `/announcement` render beyond the shell set in ../mdi.ts.
import { addIcon, type IconifyIcon } from "@iconify/svelte";
import pin from "@iconify-icons/mdi/pin";
import commentTextMultiple from "@iconify-icons/mdi/comment-text-multiple";
import alertOctagon from "@iconify-icons/mdi/alert-octagon";
import account from "@iconify-icons/mdi/account";

const icons: Record<string, IconifyIcon> = {
  "mdi:pin": pin,
  "mdi:comment-text-multiple": commentTextMultiple,
  "mdi:alert-octagon": alertOctagon,
  "mdi:account": account
};

for (const [name, data] of Object.entries(icons)) addIcon(name, data);

export default icons;
